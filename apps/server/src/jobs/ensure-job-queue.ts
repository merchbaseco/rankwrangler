import type { PgBoss, Queue } from 'pg-boss';

type QueueDefinition = {
    jobName: string;
    queueOptions: Omit<Queue, 'name'>;
    schedule?: object;
};

const pgBossSchema = 'pgboss';

export const ensureJobQueue = async (boss: PgBoss, definition: QueueDefinition) => {
    const { jobName, schedule } = definition;
    const queueOptions = { deleteAfterSeconds: JOB_RETENTION_SECONDS, ...definition.queueOptions };
    // WARNING: createQueue ignores new options on an existing queue, and updateQueue refuses a policy change.
    await boss.createQueue(jobName, queueOptions);
    const current = await ensureJobRetention(boss, jobName, queueOptions.deleteAfterSeconds);
    if (!schedule) return;
    const declared = queueOptions.policy ?? 'standard';
    const stored = current?.policy;
    if (stored === declared) return;
    console.log(`[Jobs] Recreating ${jobName} queue: policy ${stored} -> ${declared}`);
    try {
        await boss
            .getDb()
            .executeSql(buildRecreateQueueSql(jobName, { ...queueOptions, policy: declared }));
    } catch (error) {
        console.error(
            `[Jobs] Could not recreate ${jobName} queue; it keeps policy ${stored}:`,
            error
        );
        return;
    }
    const recreated = (await boss.getQueue(jobName))?.policy;
    if (recreated !== declared)
        console.error(`[Jobs] ${jobName} queue still has policy ${recreated}, not ${declared}`);
};

// WARNING: pg-boss keeps finished rows 7 days by default: 500k+ rows at scan rate, scanned every minute.
export const JOB_RETENTION_SECONDS = 86_400;

export const ensureJobRetention = async (
    boss: PgBoss,
    name: string,
    deleteAfterSeconds = JOB_RETENTION_SECONDS
) => {
    const queue = await boss.getQueue(name);
    if (!queue || queue.deleteAfterSeconds === deleteAfterSeconds) return queue;
    await boss.updateQueue(name, { deleteAfterSeconds });
    return { ...queue, deleteAfterSeconds };
};

const buildRecreateQueueSql = (name: string, options: Omit<Queue, 'name'>) => {
    const queueName = quoteLiteral(name);
    return `
        DO $recreate_queue$
        BEGIN
            PERFORM set_config('lock_timeout', '30s', true);
            PERFORM 1 FROM ${pgBossSchema}.queue
            WHERE name = ${queueName} AND policy IS DISTINCT FROM ${quoteLiteral(String(options.policy))}
            FOR UPDATE;
            IF FOUND THEN
                PERFORM ${pgBossSchema}.delete_queue(${queueName});
                PERFORM ${pgBossSchema}.create_queue(${queueName}, ${quoteLiteral(JSON.stringify(options))}::jsonb);
            END IF;
        END
        $recreate_queue$
    `;
};

const quoteLiteral = (value: string) => `'${value.replaceAll("'", "''")}'`;
