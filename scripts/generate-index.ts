#!/usr/bin/env tsx

/**
 * 自动生成 docs/INDEX.md
 *
 * 功能：
 * 1. 扫描 docs/*.md 所有文件（排除 INDEX.md）
 * 2. 解析每个文件的 Markdown headers (# ## ### ####)
 * 3. 生成带锚点链接的详细目录结构（3-4 层深度）
 * 4. 添加"文档编写逻辑"说明（帮助 LLM 理解如何选择文档）
 * 5. 写入 docs/INDEX.md
 *
 * 使用：
 * pnpm run generate-index
 */

import { readdir, readFile, writeFile } from 'fs/promises';
import { join } from 'path';

interface Section {
  level: number;
  title: string;
  slug: string;
}

interface Document {
  filename: string;
  title: string;
  sections: Section[];
}

/**
 * 将 Markdown 标题转换为锚点 slug
 */
function generateSlug(title: string): string {
  return title
    .toLowerCase()
    // 保留中文、英文、数字、连字符
    .replace(/[^\u4e00-\u9fa5a-z0-9\s-]/g, '')
    // 将空格替换为连字符
    .replace(/\s+/g, '-')
    // 移除连续的连字符
    .replace(/-+/g, '-')
    // 移除首尾连字符
    .replace(/^-|-$/g, '');
}

/**
 * 解析 Markdown 文件的标题结构
 */
function parseMarkdownHeaders(content: string): Section[] {
  const lines = content.split('\n');
  const sections: Section[] = [];

  for (const line of lines) {
    const match = line.match(/^(#{1,4})\s+(.+)$/);
    if (match) {
      const level = match[1].length;
      const title = match[2].trim();
      const slug = generateSlug(title);
      sections.push({ level, title, slug });
    }
  }

  return sections;
}

/**
 * 生成详细的 Markdown 索引（3-4 层深度）
 */
function generateIndexMarkdown(documents: Document[]): string {
  let markdown = `# 项目文档索引

> 本文件由脚本自动生成，请勿手动编辑
> 生成命令：\`npm run generate-index\`
> 验证命令：\`npm run validate-index\`

---

## 📖 文档编写逻辑

本项目文档采用**分层架构**：

1. **架构层**（00）：技术选型 + 架构设计
2. **实现层**（01-04）：数据模型、接口、数据流、包结构
3. **使用层**（05）：快速开始
4. **决策层**（ADR）：架构决策记录

**阅读路径**：
- 新加入项目：必读 00 → 01 → 05
- 后端开发：必读 00 → 01 → 02 → 03
- 前端开发：必读 00 → 02 → 04 → 05
- 架构决策：必读 ADR

---

## 📚 Table of Contents

`;

  for (const doc of documents) {
    // 只显示文档标题（level 0）
    markdown += `\n- [${doc.title}](./${doc.filename})`;

    // 显示所有子章节（level 1-3）
    for (const section of doc.sections) {
      if (section.level <= 3) {  // 只显示 3 层深度
        const indent = '  '.repeat(section.level - 1);
        markdown += `\n${indent}- [${section.title}](./${doc.filename}#${section.slug})`;
      }
    }
  }

  return markdown;
}

/**
 * 对文档进行排序
 * 规则：
 * 1. 数字开头的文档按数字排序（00-architect.md, 01-datamodel.md, ...）
 * 2. 特殊文档（ADR.md, 00-core-concepts.md）排在最后
 * 3. 其他文档按字母排序
 */
function sortDocuments(filenames: string[]): string[] {
  const numbered = filenames.filter(f => /^\d{2}-/.test(f)).sort();
  const special = ['ADR.md', '00-core-concepts.md'].filter(f => filenames.includes(f));
  const others = filenames
    .filter(f => !numbered.includes(f) && !special.includes(f))
    .sort();

  return [...numbered, ...others, ...special];
}

/**
 * 主函数：生成 docs/INDEX.md
 */
async function generateIndex() {
  const docsDir = join(process.cwd(), 'docs');

  try {
    // 1. 读取 docs/ 目录下的所有 .md 文件
    const allFiles = await readdir(docsDir);
    const mdFiles = allFiles.filter(
      f => f.endsWith('.md') && f !== 'INDEX.md'
    );

    if (mdFiles.length === 0) {
      console.warn('⚠️  docs/ 目录下没有找到 Markdown 文件');
      return;
    }

    // 2. 对文档排序
    const sortedFiles = sortDocuments(mdFiles);

    // 3. 解析每个文档的标题结构
    const documents: Document[] = [];
    for (const file of sortedFiles) {
      const filePath = join(docsDir, file);
      const content = await readFile(filePath, 'utf-8');
      const sections = parseMarkdownHeaders(content);

      if (sections.length === 0) {
        console.warn(`⚠️  ${file} 没有找到标题`);
        continue;
      }

      // 第一个标题（# 一级标题）作为文档标题
      const title = sections[0].title;
      // 其余标题作为章节
      const subsections = sections.slice(1);

      documents.push({ filename: file, title, sections: subsections });
    }

    // 4. 生成 INDEX.md 内容
    const indexContent = generateIndexMarkdown(documents);

    // 5. 写入 docs/INDEX.md
    const indexPath = join(docsDir, 'INDEX.md');
    await writeFile(indexPath, indexContent);

    console.log(`✅ docs/INDEX.md 已生成`);
    console.log(`📚 包含 ${documents.length} 个文档`);
    console.log(`📖 文档列表: ${documents.map(d => d.filename).join(', ')}`);
  } catch (error) {
    console.error('❌ 生成索引失败:', error);
    process.exit(1);
  }
}

// 执行主函数
if (require.main === module) {
  generateIndex().catch(console.error);
}

export { generateIndex, parseMarkdownHeaders, generateSlug };
