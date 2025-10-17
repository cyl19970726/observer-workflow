import { describe, it, expect } from 'vitest';
import { generateSlug, parseMarkdownHeaders } from './generate-index';

describe('generateSlug', () => {
  it('should convert English title to lowercase slug', () => {
    expect(generateSlug('Architecture Design')).toBe('architecture-design');
  });

  it('should handle Chinese characters', () => {
    expect(generateSlug('架构设计')).toBe('架构设计');
  });

  it('should handle mixed Chinese and English', () => {
    expect(generateSlug('0.1 技术栈选择')).toBe('01-技术栈选择');
  });

  it('should remove special characters', () => {
    expect(generateSlug('ADR-001: Database 作为唯一真相源')).toBe('adr-001-database-作为唯一真相源');
  });

  it('should replace spaces with hyphens', () => {
    expect(generateSlug('This is a test')).toBe('this-is-a-test');
  });

  it('should remove consecutive hyphens', () => {
    expect(generateSlug('Test  -  Multiple  -  Spaces')).toBe('test-multiple-spaces');
  });
});

describe('parseMarkdownHeaders', () => {
  it('should parse headers with different levels', () => {
    const content = `# Title
## Section 1
### Subsection 1.1
## Section 2`;

    const sections = parseMarkdownHeaders(content);

    expect(sections).toHaveLength(4);
    expect(sections[0]).toEqual({
      level: 1,
      title: 'Title',
      slug: 'title'
    });
    expect(sections[1]).toEqual({
      level: 2,
      title: 'Section 1',
      slug: 'section-1'
    });
    expect(sections[2]).toEqual({
      level: 3,
      title: 'Subsection 1.1',
      slug: 'subsection-11'
    });
  });

  it('should handle Chinese headers', () => {
    const content = `# 架构设计
## 0.1 技术栈选择
### 0.1.1 为什么选择 SQLite`;

    const sections = parseMarkdownHeaders(content);

    expect(sections).toHaveLength(3);
    expect(sections[0].title).toBe('架构设计');
    expect(sections[1].title).toBe('0.1 技术栈选择');
    expect(sections[2].title).toBe('0.1.1 为什么选择 SQLite');
  });

  it('should ignore headers with more than 4 levels', () => {
    const content = `# H1
## H2
### H3
#### H4
##### H5`;

    const sections = parseMarkdownHeaders(content);

    expect(sections).toHaveLength(4);
    expect(sections.every(s => s.level <= 4)).toBe(true);
  });

  it('should handle empty content', () => {
    const sections = parseMarkdownHeaders('');
    expect(sections).toHaveLength(0);
  });

  it('should ignore lines without headers', () => {
    const content = `Some text
# Header
More text
## Another Header`;

    const sections = parseMarkdownHeaders(content);

    expect(sections).toHaveLength(2);
    expect(sections[0].title).toBe('Header');
    expect(sections[1].title).toBe('Another Header');
  });
});
