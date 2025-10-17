import { describe, it, expect } from 'vitest';
import { extractLinks } from './validate-index';

describe('extractLinks', () => {
  it('should extract file links without anchors', () => {
    const content = `- [Document 1](./01-doc.md)
- [Document 2](./02-doc.md)`;

    const links = extractLinks(content);

    expect(links).toHaveLength(2);
    expect(links[0]).toEqual({ file: '01-doc.md', anchor: undefined });
    expect(links[1]).toEqual({ file: '02-doc.md', anchor: undefined });
  });

  it('should extract file links with anchors', () => {
    const content = `- [Section 1](./01-doc.md#section-1)
- [Section 2](./01-doc.md#section-2)`;

    const links = extractLinks(content);

    expect(links).toHaveLength(2);
    expect(links[0]).toEqual({ file: '01-doc.md', anchor: 'section-1' });
    expect(links[1]).toEqual({ file: '01-doc.md', anchor: 'section-2' });
  });

  it('should extract nested links with Chinese anchors', () => {
    const content = `- [00 — 架构设计](./00-architect.md)
  - [0.1 技术栈选择](./00-architect.md#01-技术栈选择)
    - [0.1.1 为什么选择 SQLite](./00-architect.md#011-为什么选择-sqlite)`;

    const links = extractLinks(content);

    expect(links).toHaveLength(3);
    expect(links[0]).toEqual({ file: '00-architect.md', anchor: undefined });
    expect(links[1]).toEqual({ file: '00-architect.md', anchor: '01-技术栈选择' });
    expect(links[2]).toEqual({ file: '00-architect.md', anchor: '011-为什么选择-sqlite' });
  });

  it('should handle mixed content', () => {
    const content = `# Index

Some text here

- [Document 1](./01-doc.md)
  - [Section 1.1](./01-doc.md#section-11)
- [Document 2](./02-doc.md)

More text`;

    const links = extractLinks(content);

    expect(links).toHaveLength(3);
  });

  it('should return empty array for content without links', () => {
    const content = `# Title

Some text without any links.`;

    const links = extractLinks(content);

    expect(links).toHaveLength(0);
  });

  it('should ignore external links', () => {
    const content = `- [Internal](./doc.md)
- [External](https://example.com)
- [Another Internal](./another.md#anchor)`;

    const links = extractLinks(content);

    // Should only extract internal links (starting with ./)
    expect(links).toHaveLength(2);
    expect(links[0].file).toBe('doc.md');
    expect(links[1].file).toBe('another.md');
  });
});
