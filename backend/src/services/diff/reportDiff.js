import { diffWords } from 'diff';
import { STATUS_LABELS } from '../magma/sync.js';

function normalizeForDiff(text) {
    return String(text || '')
        .replace(/\r\n/g, '\n')
        .replace(/[ \t]+/g, ' ')
        .replace(/\n{2,}/g, '\n')
        .trim();
}

function buildTextDiff(oldText, newText) {
    const a = normalizeForDiff(oldText);
    const b = normalizeForDiff(newText);
    if (a === b) {
        return { changed: false, segments: a ? [{ type: 'unchanged', text: a }] : [] };
    }

    const parts = diffWords(a, b);
    return {
        changed: true,
        segments: parts.map((p) => ({
            type: p.added ? 'added' : p.removed ? 'removed' : 'unchanged',
            text: p.value,
        })),
    };
}

export function formatVarReport(row) {
    if (!row) return null;
    let seismic = [];
    try {
        seismic = JSON.parse(row.seismic_json || '[]');
    } catch {
        seismic = [];
    }

    return {
        notice_number: row.notice_number,
        report_date: row.report_date,
        activity_level: row.activity_level,
        activity_label: STATUS_LABELS[row.activity_level] || `Level ${row.activity_level}`,
        reporter: row.reporter_name,
        visual: {
            summary: row.visual_summary,
            other: row.visual_other,
            photo_url: row.visual_photo_url,
        },
        climatology: row.climatology_summary,
        seismic,
        recommendation_official: row.recommendation_text,
        fetched_at: row.fetched_at,
    };
}

export function compareVarReports(fromRow, toRow, latestNoticeNumber) {
    const fromLevel = Number(fromRow.activity_level);
    const toLevel = Number(toRow.activity_level);
    const direction =
        toLevel > fromLevel ? 'ESCALATED' : toLevel < fromLevel ? 'DEESCALATED' : 'UNCHANGED';

    const recommendationDiff = buildTextDiff(fromRow.recommendation_text, toRow.recommendation_text);
    const visualSummaryDiff = buildTextDiff(fromRow.visual_summary, toRow.visual_summary);
    const visualOtherDiff = buildTextDiff(fromRow.visual_other, toRow.visual_other);

    const isSameVersion = fromRow.notice_number === toRow.notice_number;
    const isPosterLatest = fromRow.notice_number === latestNoticeNumber;

    return {
        comparison_status: isPosterLatest ? 'UP_TO_DATE' : 'OUTDATED',
        is_same_version: isSameVersion,
        is_latest: isPosterLatest,
        from_report: formatVarReport(fromRow),
        to_report: formatVarReport(toRow),
        changes: {
            has_any_change:
                fromLevel !== toLevel ||
                recommendationDiff.changed ||
                visualSummaryDiff.changed ||
                visualOtherDiff.changed,
            activity_level_changed: fromLevel !== toLevel,
            activity_direction: direction,
            recommendation_changed: recommendationDiff.changed,
            recommendation_diff: recommendationDiff.segments,
            visual_summary_changed: visualSummaryDiff.changed,
            visual_summary_diff: visualSummaryDiff.segments,
            visual_other_changed: visualOtherDiff.changed,
            visual_other_diff: visualOtherDiff.segments,
        },
    };
}