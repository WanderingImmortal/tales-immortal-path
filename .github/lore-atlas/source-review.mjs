import { createHash } from 'node:crypto';

export const hash = value => createHash('sha256').update(value).digest('hex');

const lines = text => text.replace(/\r\n/g, '\n').replace(/\n$/, '').split('\n');
const clean = text => text.split('\n').map(line => line.trimEnd()).join('\n').trim();
const headings = content => lines(content).flatMap((line,index) =>
    /^#{1,6}\s+\S/.test(line) ? [{ title: line.trim(), line: index + 1 }] : []);

export function evidenceSpan(source, content) {
    const all = lines(content);
    const sections = headings(content);
    const section = source.section?.replace(/^#+\s*/, '').trim();
    const matching = section ? sections.filter(item => item.title.replace(/^#+\s*/, '') === section) : [];
    if (section && matching.length !== 1) return null;
    let range = source.lines;
    if (!range && section) {
        const start = matching[0].line;
        const depth = matching[0].title.indexOf(' ');
        const end = sections.find(item => item.line > start && item.title.indexOf(' ') <= depth)?.line ?? all.length + 1;
        range = { start, end: end - 1 };
    }
    range ??= { start: 1, end: all.length };
    if (!Number.isInteger(range.start) || !Number.isInteger(range.end) ||
        range.start < 1 || range.end < range.start || range.end > all.length) return null;
    const heading = matching[0]?.title ?? sections.findLast(item => item.line <= range.start)?.title;
    const text = clean(all.slice(range.start - 1, range.end).join('\n'));
    return text ? { ...range, heading, text } : null;
}

function matchingRanges(content, snippet) {
    if (!snippet) return [];
    const haystack = lines(content).map(line => line.trimEnd());
    const needle = lines(snippet);
    // Retain indentation in the middle of a passage. Its first and last lines may be padded.
    return haystack.flatMap((line,index) => {
        if (line.trim() !== needle[0].trim() || index + needle.length > haystack.length) return [];
        const candidate = clean(haystack.slice(index, index + needle.length).join('\n'));
        return candidate === snippet ? [{ start: index + 1, end: index + needle.length }] : [];
    });
}

function findPath(repo, source, revision, span) {
    const unchangedPath = repo.blob(revision, source.path);
    if (unchangedPath !== null) return { path: source.path, content: unchangedPath };
    const changes = repo.changes(source.revision, revision);
    const rename = changes.find(entry => entry.status === 'R' && entry.previous === source.path);
    if (rename) return { path: rename.path, content: repo.blob(revision, rename.path) };

    // Also catch an unstaged move, where Git sees a deletion and an untracked addition.
    const candidates = changes.filter(entry => entry.status === 'A' &&
        entry.path.endsWith(source.path.slice(source.path.lastIndexOf('.'))));
    const matches = candidates.flatMap(({ path }) => {
        const content = repo.blob(revision, path);
        return content !== null && matchingRanges(content, span.text).length === 1 ? [{ path, content }] : [];
    });
    return matches.length === 1 ? matches[0] : { path: source.path, content: null };
}

export function compareSource(repo, source, current, record) {
    if (!repo.commit(source.revision)) {
        record.status = 'unavailable';
        return { code: 'pinned-unavailable', level: 'unavailable', detail: 'The pinned evidence commit is unavailable locally.' };
    }
    const historical = repo.blob(source.revision, source.path);
    const span = historical === null ? null : evidenceSpan(source, historical);
    if (!span) {
        record.status = 'broken';
        return { code: 'invalid-pinned-locator', level: 'structural', detail: 'The pinned path, section, or evidence lines do not resolve.' };
    }
    record.indexedLines = { start: span.start, end: span.end };
    if (span.heading) record.section = span.heading.replace(/^#+\s*/, '');
    if (!current) {
        record.status = 'unavailable';
        return { code: 'current-unavailable', level: 'unavailable', detail: 'No local current revision is available for comparison.' };
    }
    if (current.revision && !repo.commit(current.revision)) {
        record.status = 'unavailable';
        return { code: 'current-unavailable', level: 'unavailable', detail: 'The current revision was observed but its contents are unavailable locally.' };
    }

    const { path, content } = findPath(repo, source, current.revision, span);
    record.currentPath = path;
    if (content === null) {
        record.status = 'review';
        return { code: 'source-removed', level: 'review', detail: 'The current source path is missing and no unique rename was found.' };
    }
    const renamed = path !== source.path;
    if (historical === content) {
        record.currentLines = record.indexedLines;
        record.status = renamed ? 'relocated' : 'current';
        return renamed ? { code: 'source-renamed', level: 'info', detail: `Same text at ${path}.` } : null;
    }
    const atOldLocation = evidenceSpan(source, content);
    const matches = atOldLocation?.text === span.text
        ? [{ start: atOldLocation.start, end: atOldLocation.end }]
        : matchingRanges(content, span.text);
    if (matches.length === 1) {
        const location = matches[0];
        record.currentLines = location;
        const shifted = location.start !== span.start || location.end !== span.end;
        const sectionMoved = source.section && !atOldLocation;
        record.status = renamed || shifted || sectionMoved ? 'relocated' : 'current';
        if (renamed || shifted || sectionMoved) {
            return { code: renamed ? 'source-renamed' : 'evidence-moved', level: 'info',
                detail: `The quoted passage is unchanged at ${path}:${location.start}–${location.end}.${sectionMoved ? ' Review the heading locator.' : ''}` };
        }
        record.outsideExcerptChanged = true;
        return null;
    }
    const currentHeading = headings(content).filter(item => item.title === span.heading);
    if (currentHeading.length === 1) record.currentSectionLine = currentHeading[0].line;
    const currentLines = lines(content);
    const original = lines(span.text);
    const first = currentLines.flatMap((line,index) => line.trim() === original[0].trim() ? [index] : []);
    const last = currentLines.flatMap((line,index) => line.trim() === original.at(-1).trim() ? [index] : []);
    const scoped = first.length === 1 && last.length === 1 && first[0] < last[0]
        ? currentLines.slice(first[0], last[0] + 1).join('\n') : content;
    record.status = 'review';
    return {
        code: matches.length ? 'ambiguous-locator' : 'evidence-changed',
        level: 'review',
        detail: matches.length ? 'The passage occurs in several locations. Check which occurrence is authoritative.'
            : `The pinned passage differs in the current document${renamed ? ` at ${path}` : ''}.`,
        version: hash(clean(scoped))
    };
}

// Existing authored registry tables use a top-level declaration and four-space object keys.
// This locates textual entries without evaluating game scripts or their global state.
export function registryEntry(content, registry, key) {
    if (content === null) return null;
    const source = lines(content);
    const start = source.findIndex(line => [`const ${registry} = {`, `const ${registry} = [`].includes(line.trimEnd()));
    if (start < 0) return null;
    const array = source[start].trimEnd().endsWith('[');
    const end = source.findIndex((line,index) => index > start && (array ? /^\];\s*$/ : /^};\s*$/).test(line));
    if (end < 0) return null;
    if (array) {
        const starts = source.slice(start + 1, end).flatMap((line, index) =>
            /^ {4}\{/.test(line) ? [start + 1 + index] : []);
        for (const [index, line] of starts.entries()) {
            const entry = source.slice(line, starts[index + 1] ?? end);
            const text = entry[0].trimEnd().endsWith('},') ? entry[0] : entry.join('\n').split(/^ {4}\},?\s*$/m)[0];
            const identity = /^\s*\{?\s*(?:id|name):\s*(['"])([^'"]+)\1/.exec(text);
            if (identity?.[2] === key) return clean(text);
        }
        return null;
    }
    if (end < 0) return null;
    const keys = source.slice(start + 1, end).flatMap((line,index) => {
        const match = /^ {4}([\w$]+):\s*\{/.exec(line);
        return match ? [{ key: match[1], line: start + 1 + index }] : [];
    });
    const index = keys.findIndex(entry => entry.key === key);
    if (index < 0) return null;
    return clean(source.slice(keys[index].line, keys[index + 1]?.line ?? end).join('\n'));
}
