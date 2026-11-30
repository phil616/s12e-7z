import { describe, expect, it } from 'vitest'
import {
  FileSelectionError,
  appendSelectedFiles,
  sanitizeArchivePath,
  sanitizeSegment,
  totalSize,
  validateSourceEntries,
  type RawFileEntry,
} from '../../src/lib/files'

function entry(path: string, contents: string | Uint8Array = 'x'): RawFileEntry {
  const data = typeof contents === 'string' ? [contents] : [contents]
  return { path, file: new File(data, path.split('/').pop() ?? path) }
}

describe('sanitizeSegment', () => {
  it('replaces Windows-illegal characters and trailing dots/spaces', () => {
    expect(sanitizeSegment('a:b?.txt')).toBe('a_b_.txt')
    expect(sanitizeSegment('name... ')).toBe('name')
    expect(sanitizeSegment('a/b')).toBe('a_b')
  })

  it('escapes reserved device names', () => {
    expect(sanitizeSegment('CON')).toBe('_CON')
    expect(sanitizeSegment('con.txt')).toBe('_con.txt')
    expect(sanitizeSegment('LPT9.log')).toBe('_LPT9.log')
    expect(sanitizeSegment('console.txt')).toBe('console.txt')
  })

  it('normalizes Unicode and keeps dotfiles', () => {
    expect(sanitizeSegment('e\u0301.txt')).toBe('é.txt')
    expect(sanitizeSegment('.gitignore')).toBe('.gitignore')
  })

  it('truncates very long segments while keeping the extension', () => {
    const long = `${'a'.repeat(300)}.txt`
    const result = sanitizeSegment(long)
    expect(result.length).toBeLessThanOrEqual(120)
    expect(result.endsWith('.txt')).toBe(true)
  })
})

describe('sanitizeArchivePath', () => {
  it('normalizes separators, absolute roots and drive letters', () => {
    expect(sanitizeArchivePath('/etc/passwd')).toBe('etc/passwd')
    expect(sanitizeArchivePath('C:\\tmp\\a.txt')).toBe('tmp/a.txt')
    expect(sanitizeArchivePath('dir//sub/./a.txt')).toBe('dir/sub/a.txt')
    expect(sanitizeArchivePath('中文 目录/文件.txt')).toBe('中文 目录/文件.txt')
  })

  it('rejects traversal and empty paths', () => {
    expect(() => sanitizeArchivePath('../evil.txt')).toThrow(FileSelectionError)
    expect(() => sanitizeArchivePath('a/../../evil.txt')).toThrow(FileSelectionError)
    expect(() => sanitizeArchivePath('/')).toThrow(FileSelectionError)
  })

  it('rejects paths longer than the limit', () => {
    const deep = Array.from({ length: 4 }, () => 'd'.repeat(70)).join('/')
    expect(deep.length).toBeGreaterThan(240)
    expect(() => sanitizeArchivePath(deep)).toThrow(/exceeds/)
  })
})

describe('validateSourceEntries', () => {
  it('accepts exactly one flat file in single mode', () => {
    expect(() => validateSourceEntries([entry('a.txt')], 'single')).not.toThrow()
    expect(() => validateSourceEntries([entry('a.txt'), entry('b.txt')], 'single')).toThrow(
      FileSelectionError,
    )
    expect(() => validateSourceEntries([entry('dir/a.txt')], 'single')).toThrow(FileSelectionError)
  })

  it('accepts multiple flat files but no folders in multi mode', () => {
    expect(() => validateSourceEntries([entry('a.txt'), entry('b.txt')], 'multi')).not.toThrow()
    expect(() => validateSourceEntries([entry('dir/a.txt')], 'multi')).toThrow(FileSelectionError)
  })

  it('requires directory paths in folder mode', () => {
    expect(() => validateSourceEntries([entry('folder/a.txt')], 'folder')).not.toThrow()
    expect(() => validateSourceEntries([entry('a.txt')], 'folder')).toThrow(FileSelectionError)
  })
})

describe('appendSelectedFiles', () => {
  it('resolves case-insensitive collisions with a numeric suffix', () => {
    const first = appendSelectedFiles([], [entry('A.txt', 'one'), entry('b.txt', 'two')])
    const merged = appendSelectedFiles(first, [entry('a.txt', 'three'), entry('B.txt', 'four')])
    expect(merged.map((file) => file.path)).toEqual(['A.txt', 'b.txt', 'a (2).txt', 'B (2).txt'])
    expect(totalSize(merged)).toBe(3 + 3 + 5 + 4)
  })

  it('keeps directory structure and basenames', () => {
    const files = appendSelectedFiles([], [entry('top/sub/文件.txt', 'abc')])
    expect(files[0].path).toBe('top/sub/文件.txt')
    expect(files[0].name).toBe('文件.txt')
    expect(files[0].size).toBe(3)
  })

  it('throws on unsafe paths instead of silently rewriting them', () => {
    expect(() => appendSelectedFiles([], [entry('../evil.txt')])).toThrow(FileSelectionError)
  })
})
