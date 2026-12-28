import React, { useState } from 'react';
import { Check, ChevronDown, ChevronUp, Copy, Download, Hash } from 'lucide-react';
import { cn } from '../../utils/cn';
import { downloadTextFile } from '../../utils/format';

interface CodeBlockProps {
  code: string;
  language?: string;
  showLineNumbers?: boolean;
  collapsible?: boolean;
  maxHeightClass?: string;
  className?: string;
}

const LANG_EXT: Record<string, string> = {
  python: 'py',
  py: 'py',
  javascript: 'js',
  js: 'js',
  typescript: 'ts',
  ts: 'ts',
  json: 'json',
  bash: 'sh',
  sh: 'sh',
  curl: 'sh',
  html: 'html',
  css: 'css',
  text: 'txt',
};

function highlightLine(line: string, lang: string): React.ReactNode {
  if (!['python', 'py', 'javascript', 'js', 'typescript', 'ts', 'json', 'bash', 'sh', 'curl'].includes(lang)) {
    return line;
  }
  const tokenRegex =
    /(#.*$|\/\/.*$|"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|\b(?:def|return|if|else|elif|for|while|in|import|from|class|try|except|finally|with|as|True|False|None|const|let|var|function|async|await|export|new|true|false|null|curl|not|and|or)\b|\b\d+(?:\.\d+)?\b)/g;

  const parts: React.ReactNode[] = [];
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let k = 0;

  while ((match = tokenRegex.exec(line)) !== null) {
    if (match.index > lastIndex) {
      parts.push(line.slice(lastIndex, match.index));
    }
    const tok = match[0];
    let colorClass = 'text-[var(--text-primary)]';
    if (tok.startsWith('#') || tok.startsWith('//')) {
      colorClass = 'text-[var(--text-muted)] italic';
    } else if (tok.startsWith('"') || tok.startsWith("'")) {
      colorClass = 'text-[var(--chart-secondary)]';
    } else if (/^\d/.test(tok)) {
      colorClass = 'text-[var(--warning)]';
    } else {
      colorClass = 'text-[var(--accent-hover)]';
    }
    parts.push(
      <span key={k++} className={colorClass}>
        {tok}
      </span>
    );
    lastIndex = match.index + tok.length;
  }
  if (lastIndex < line.length) {
    parts.push(line.slice(lastIndex));
  }
  return parts;
}

export function CodeBlock({
  code,
  language = 'text',
  showLineNumbers: initialLineNumbers = true,
  collapsible = true,
  maxHeightClass = 'max-h-[420px]',
  className,
}: CodeBlockProps) {
  const [copied, setCopied] = useState(false);
  const [lineNumbers, setLineNumbers] = useState(initialLineNumbers);
  const [collapsed, setCollapsed] = useState(false);
  const normalizedLang = language.toLowerCase();
  const lines = code.replace(/\n$/, '').split('\n');

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  };

  const handleDownload = () => {
    const ext = LANG_EXT[normalizedLang] ?? 'txt';
    downloadTextFile(`infera-snippet.${ext}`, code);
  };

  return (
    <div
      className={cn(
        'my-3 overflow-hidden rounded-[12px] border border-[var(--border)] bg-[var(--code-bg)]',
        className
      )}
    >
      <div className="flex items-center justify-between gap-2 border-b border-[var(--border)] bg-[var(--surface-elevated)]/80 px-3 py-1.5">
        <span className="font-mono text-[11px] font-medium uppercase tracking-wider text-[var(--text-secondary)]">
          {language}
          <span className="ml-2 text-[var(--text-muted)] lowercase">{lines.length} lines</span>
        </span>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => setLineNumbers((v) => !v)}
            title="Toggle line numbers"
            aria-label="Toggle line numbers"
            className={cn(
              'inline-flex h-6 items-center gap-1 rounded-[5px] px-1.5 text-[11px] cursor-pointer transition-colors',
              lineNumbers
                ? 'bg-[var(--surface-selected)] text-[var(--text-primary)]'
                : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
            )}
          >
            <Hash className="h-3 w-3" />
          </button>
          <button
            type="button"
            onClick={handleDownload}
            title="Download snippet"
            aria-label="Download snippet"
            className="inline-flex h-6 items-center rounded-[5px] px-1.5 text-[11px] text-[var(--text-secondary)] hover:bg-[var(--surface-hover)] hover:text-[var(--text-primary)] cursor-pointer"
          >
            <Download className="h-3 w-3" />
          </button>
          {collapsible && lines.length > 6 && (
            <button
              type="button"
              onClick={() => setCollapsed((v) => !v)}
              title={collapsed ? 'Expand code' : 'Collapse code'}
              aria-label={collapsed ? 'Expand code' : 'Collapse code'}
              className="inline-flex h-6 items-center rounded-[5px] px-1.5 text-[11px] text-[var(--text-secondary)] hover:bg-[var(--surface-hover)] hover:text-[var(--text-primary)] cursor-pointer"
            >
              {collapsed ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronUp className="h-3.5 w-3.5" />}
            </button>
          )}
          <button
            type="button"
            onClick={handleCopy}
            className="inline-flex h-6 items-center gap-1 rounded-[5px] border border-[var(--border)] bg-[var(--surface)] px-2 text-[11px] font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
          >
            {copied ? (
              <>
                <Check className="h-3 w-3 text-[var(--success)]" />
                Copied
              </>
            ) : (
              <>
                <Copy className="h-3 w-3" />
                Copy
              </>
            )}
          </button>
        </div>
      </div>

      {!collapsed && (
        <div className={cn('overflow-auto p-3.5 text-[13px] leading-[1.6]', maxHeightClass)}>
          <pre className="m-0 font-mono">
            <code>
              {lines.map((line, idx) => (
                <div key={idx} className="table-row">
                  {lineNumbers && (
                    <span className="table-cell select-none pr-4 text-right text-[11px] text-[var(--text-muted)]/70 tabular-nums">
                      {idx + 1}
                    </span>
                  )}
                  <span className="table-cell whitespace-pre">{highlightLine(line, normalizedLang)}</span>
                </div>
              ))}
            </code>
          </pre>
        </div>
      )}
    </div>
  );
}
