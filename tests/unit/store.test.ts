import { describe, it, expect, beforeEach } from 'vitest';
import { actions, getData, sanitize, exportJSON, parseBackup, STORAGE_KEY } from '../../src/store/store';

describe('local learning store', () => {
  beforeEach(() => actions.reset());
  it('persists to localStorage', () => {
    actions.toggleComplete('m01');
    expect(JSON.parse(localStorage.getItem(STORAGE_KEY)!).completed.m01).toBeTypeOf('number');
    actions.toggleComplete('m01');
    expect(getData().completed.m01).toBeUndefined();
  });
  it('bookmarks toggle and notes delete when empty', () => {
    actions.toggleBookmark({ id: 'x', kind: 'chapter', path: '/learn/m01', title: 'x' });
    expect(getData().bookmarks).toHaveLength(1);
    actions.toggleBookmark({ id: 'x', kind: 'chapter', path: '/learn/m01', title: 'x' });
    expect(getData().bookmarks).toHaveLength(0);
    actions.setNote('m02', 'hello');
    expect(getData().notes.m02.text).toBe('hello');
    actions.setNote('m02', '  ');
    expect(getData().notes.m02).toBeUndefined();
  });
  it('Leitner boxes advance and reset', () => {
    actions.reviewCard('m01:0', true);
    actions.reviewCard('m01:0', true);
    expect(getData().flashcards['m01:0'].box).toBe(2);
    actions.reviewCard('m01:0', false);
    expect(getData().flashcards['m01:0'].box).toBe(0);
  });
  it('recent list is de-duplicated and capped', () => {
    for (let i = 0; i < 30; i++) actions.visit(`m${i % 25}`);
    actions.visit('m3');
    expect(getData().recent[0].chapterId).toBe('m3');
    expect(getData().recent.length).toBeLessThanOrEqual(20);
    expect(new Set(getData().recent.map((r) => r.chapterId)).size).toBe(getData().recent.length);
  });
  it('backup round trip (replace) and merge', () => {
    actions.toggleComplete('m05');
    actions.setNote('m05', 'note A');
    const backup = exportJSON();
    actions.reset();
    actions.toggleComplete('m06');
    actions.importData(parseBackup(backup), 'merge');
    expect(Object.keys(getData().completed).sort()).toEqual(['m05', 'm06']);
    expect(getData().notes.m05.text).toBe('note A');
    actions.importData(parseBackup(backup), 'replace');
    expect(Object.keys(getData().completed)).toEqual(['m05']);
  });
  it('sanitize tolerates garbage', () => {
    expect(sanitize(null).bookmarks).toEqual([]);
    expect(sanitize({ bookmarks: 'x', completed: [] }).bookmarks).toEqual([]);
    expect(() => parseBackup('not json')).toThrow();
  });
});
