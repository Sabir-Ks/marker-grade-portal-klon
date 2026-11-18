const mysql = require('mysql2/promise');

async function checkOrphans() {
    const db = await mysql.createConnection({ host: 'localhost', user: 'root', password: 'Windows8Home', database: 'marker_trial' });

    const [allMarkers] = await db.query('SELECT FIN, SAA, SUBJ FROM markers14');
    const markerFinSet = new Set(allMarkers.map(m => String(m.FIN).trim().toUpperCase()));
    console.log('Total markers in markers14:', allMarkers.length);

    const [evals] = await db.query('SELECT DISTINCT marker_fin, marker_saa FROM exam_evaluations');
    const orphanedEvals = evals.filter(e => !markerFinSet.has(String(e.marker_fin).trim().toUpperCase()));
    console.log('Orphaned in exam_evaluations:', orphanedEvals);

    const [sessions] = await db.query('SELECT DISTINCT marker_fin, marker_saa, stage, part, created_at FROM exam_sessions');
    const orphanedSessions = sessions.filter(s => !markerFinSet.has(String(s.marker_fin).trim().toUpperCase()));
    console.log('Orphaned in exam_sessions:', orphanedSessions);

    const [drafts] = await db.query('SELECT DISTINCT marker_fin, stage, part, updated_at FROM exam_drafts');
    const orphanedDrafts = drafts.filter(d => !markerFinSet.has(String(d.marker_fin).trim().toUpperCase()));
    console.log('Orphaned in exam_drafts:', orphanedDrafts);

    try {
        const [logs] = await db.query('SELECT * FROM logs ORDER BY id DESC LIMIT 50');
        console.log('Recent logs count:', logs.length);
        const orphanLogs = logs.filter(l => l.marker_fin && !markerFinSet.has(String(l.marker_fin).trim().toUpperCase()));
        console.log('Orphaned in logs:', orphanLogs);
    } catch (e) {
        console.log('Logs query:', e.message);
    }

    await db.end();
}

checkOrphans().catch(console.error);
