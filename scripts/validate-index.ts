#!/usr/bin/env tsx

/**
 * 验证 docs/INDEX.md 正确性
 *
 * 检查：
 * 1. 所有文件链接存在
 * 2. 所有锚点链接存在
 * 3. 没有遗漏的文档
 *
 * 使用：
 * pnpm run validate-index
 */

import { readdir, readFile, stat } from 'fs/promises';
import { join } from 'path';
import { parseMarkdownHeaders, generateSlug } from './generate-index';

interface ValidationError {
  type: 'missing_file' | 'missing_anchor' | 'missing_document';
  message: string;
  file?: string;
  anchor?: string;
}

/**
 * 提取 INDEX.md 中的所有链接
 */
function extractLinks(content: string): Array<{ file: string; anchor?: string }> {
  const links: Array<{ file: string; anchor?: string }> = [];
  const regex = /\[.+?\]\(\.\/(.+?\.md)(#(.+?))?\)/g;

  let match;
  while ((match = regex.exec(content)) !== null) {
    const file = match[1];
    const anchor = match[3];
    links.push({ file, anchor });
  }

  return links;
}

/**
 * 检查文件是否存在
 */
async function checkFileExists(docsDir: string, filename: string): Promise<boolean> {
  try {
    const filePath = join(docsDir, filename);
    const stats = await stat(filePath);
    return stats.isFile();
  } catch {
    return false;
  }
}

/**
 * 检查锚点是否存在（通过解析目标文件的 headers）
 */
async function checkAnchorExists(
  docsDir: string,
  filename: string,
  anchor: string
): Promise<boolean> {
  try {
    const filePath = join(docsDir, filename);
    const content = await readFile(filePath, 'utf-8');
    const sections = parseMarkdownHeaders(content);

    // 检查是否有匹配的 slug
    return sections.some(section => section.slug === anchor);
  } catch {
    return false;
  }
}

/**
 * 获取所有应该被索引的文档
 */
async function getExpectedDocuments(docsDir: string): Promise<string[]> {
  const allFiles = await readdir(docsDir);
  return allFiles.filter(f => f.endsWith('.md') && f !== 'INDEX.md').sort();
}

/**
 * 获取 INDEX.md 中已索引的文档
 */
function getIndexedDocuments(indexContent: string): string[] {
  const links = extractLinks(indexContent);
  const uniqueFiles = [...new Set(links.map(link => link.file))];
  return uniqueFiles.sort();
}

/**
 * 主函数：验证 docs/INDEX.md
 */
async function validateIndex() {
  const docsDir = join(process.cwd(), 'docs');
  const indexPath = join(docsDir, 'INDEX.md');
  const errors: ValidationError[] = [];

  try {
    // 1. 检查 INDEX.md 是否存在
    const indexExists = await checkFileExists(docsDir, 'INDEX.md');
    if (!indexExists) {
      console.error('❌ docs/INDEX.md 不存在');
      console.log('💡 运行 `pnpm run generate-index` 生成索引');
      process.exit(1);
    }

    // 2. 读取 INDEX.md
    const indexContent = await readFile(indexPath, 'utf-8');

    // 3. 提取所有链接
    const links = extractLinks(indexContent);
    console.log(`📋 INDEX.md 包含 ${links.length} 个链接`);

    // 4. 验证文件链接
    console.log('\n🔍 验证文件链接...');
    for (const link of links) {
      const exists = await checkFileExists(docsDir, link.file);
      if (!exists) {
        errors.push({
          type: 'missing_file',
          message: `文件不存在: ${link.file}`,
          file: link.file
        });
      }
    }

    // 5. 验证锚点链接
    console.log('🔍 验证锚点链接...');
    const anchorLinks = links.filter(link => link.anchor);
    for (const link of anchorLinks) {
      const exists = await checkAnchorExists(docsDir, link.file, link.anchor!);
      if (!exists) {
        errors.push({
          type: 'missing_anchor',
          message: `锚点不存在: ${link.file}#${link.anchor}`,
          file: link.file,
          anchor: link.anchor
        });
      }
    }

    // 6. 检查是否有遗漏的文档
    console.log('🔍 检查遗漏的文档...');
    const expectedDocs = await getExpectedDocuments(docsDir);
    const indexedDocs = getIndexedDocuments(indexContent);

    const missingDocs = expectedDocs.filter(doc => !indexedDocs.includes(doc));
    for (const doc of missingDocs) {
      errors.push({
        type: 'missing_document',
        message: `文档未被索引: ${doc}`,
        file: doc
      });
    }

    // 7. 输出结果
    console.log('\n' + '='.repeat(50));
    if (errors.length === 0) {
      console.log('✅ 验证通过！INDEX.md 完全正确');
      console.log(`📚 已索引 ${indexedDocs.length} 个文档`);
      console.log(`🔗 包含 ${links.length} 个链接`);
    } else {
      console.log(`❌ 发现 ${errors.length} 个错误：\n`);

      // 按类型分组显示错误
      const fileErrors = errors.filter(e => e.type === 'missing_file');
      const anchorErrors = errors.filter(e => e.type === 'missing_anchor');
      const docErrors = errors.filter(e => e.type === 'missing_document');

      if (fileErrors.length > 0) {
        console.log('📄 文件不存在:');
        fileErrors.forEach(e => console.log(`   - ${e.message}`));
        console.log();
      }

      if (anchorErrors.length > 0) {
        console.log('⚓ 锚点不存在:');
        anchorErrors.forEach(e => console.log(`   - ${e.message}`));
        console.log();
      }

      if (docErrors.length > 0) {
        console.log('📋 文档未被索引:');
        docErrors.forEach(e => console.log(`   - ${e.message}`));
        console.log();
      }

      console.log('💡 运行 `pnpm run generate-index` 重新生成索引');
      process.exit(1);
    }
  } catch (error) {
    console.error('❌ 验证失败:', error);
    process.exit(1);
  }
}

// 执行主函数
if (require.main === module) {
  validateIndex().catch(console.error);
}

export { validateIndex, extractLinks };
