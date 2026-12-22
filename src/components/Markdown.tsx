import { memo, Children, isValidElement, type ReactNode, type ReactElement } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import remarkMath from 'remark-math';
import rehypeKatex from 'rehype-katex';
import { Link } from 'react-router-dom';
import katex from 'katex';
import { calloutStyle } from './ui';

const CALLOUT_RE = /^\s*\[!(VERIFIED|PRINCIPLE|MODEL|CALCULATED|ASSUMPTION|ESTIMATE|MEASURED|MISCONCEPTION|TROUBLESHOOT|WARNING|NOTE|TIP|IMPORTANT|CAUTION)\]\s*/;

const ALIAS: Record<string, string> = { TIP: 'PRINCIPLE', IMPORTANT: 'WARNING', CAUTION: 'WARNING' };

/** Recursively find the leading text of a node to detect callout markers. */
function firstText(node: ReactNode): string | null {
  if (typeof node === 'string') return node;
  if (Array.isArray(node)) {
    for (const n of node) {
      const t = firstText(n);
      if (t !== null && t.trim() !== '') return t;
    }
    return null;
  }
  if (isValidElement(node)) return firstText((node.props as { children?: ReactNode }).children);
  return null;
}

function stripMarker(node: ReactNode): ReactNode {
  let done = false;
  const walk = (n: ReactNode): ReactNode => {
    if (done) return n;
    if (typeof n === 'string') {
      if (CALLOUT_RE.test(n)) {
        done = true;
        return n.replace(CALLOUT_RE, '');
      }
      if (n.trim() !== '') done = true;
      return n;
    }
    if (Array.isArray(n)) return n.map(walk);
    if (isValidElement(n)) {
      const el = n as ReactElement<{ children?: ReactNode }>;
      return { ...el, props: { ...el.props, children: walk(el.props.children) } } as ReactElement;
    }
    return n;
  };
  return walk(node);
}

function Blockquote({ children }: { children?: ReactNode }) {
  const text = firstText(children) ?? '';
  const m = text.match(CALLOUT_RE);
  if (!m) return <blockquote>{children}</blockquote>;
  const kind = ALIAS[m[1]] ?? m[1];
  const s = calloutStyle(kind);
  const content = Children.toArray(stripMarker(children));
  return (
    <div className={`not-prose my-4 rounded-r-md border-l-4 px-4 py-2 text-sm ${s.cls}`} role="note">
      <div className="mb-1 text-[11px] font-semibold uppercase tracking-wide text-slate-600 dark:text-slate-300">{s.label}</div>
      <div className="prose prose-sm prose-slate max-w-none dark:prose-invert prose-p:my-1 prose-code:before:content-none prose-code:after:content-none">{content}</div>
    </div>
  );
}

function A({ href, children }: { href?: string; children?: ReactNode }) {
  if (href && href.startsWith('#/')) return <Link to={href.slice(1)}>{children}</Link>;
  if (href && href.startsWith('/')) return <Link to={href}>{children}</Link>;
  return (
    <a href={href} target="_blank" rel="noreferrer noopener">
      {children}
    </a>
  );
}

interface HNode { type: string; tagName?: string; properties?: Record<string, unknown>; children?: HNode[] }
/** Make horizontally scrollable display equations keyboard-focusable (WCAG scrollable-region-focusable). */
function rehypeFocusableMath() {
  return (tree: HNode) => {
    const walk = (n: HNode) => {
      const cls = n.properties?.className;
      if (n.type === 'element' && Array.isArray(cls) && cls.includes('katex-display')) n.properties = { ...n.properties, tabIndex: 0 };
      n.children?.forEach(walk);
    };
    walk(tree);
  };
}

/** Content authors sometimes escape backticks inside String.raw; normalise them. */
const normalise = (md: string) => md.replace(/\\`/g, '`');

export const Markdown = memo(function Markdown({ children, className = 'prose-vl' }: { children: string; className?: string }) {
  return (
    <div className={className}>
      <ReactMarkdown remarkPlugins={[remarkGfm, [remarkMath, { singleDollarTextMath: true }]]} rehypePlugins={[[rehypeKatex, { throwOnError: false, strict: 'ignore' }], rehypeFocusableMath]} components={{ blockquote: Blockquote, a: A, pre: (p) => <pre tabIndex={0} {...p} />, table: (p) => <div tabIndex={0} className="overflow-x-auto"><table {...p} /></div> }}>
        {normalise(children)}
      </ReactMarkdown>
    </div>
  );
});

export function Tex({ children, block = false, className = '' }: { children: string; block?: boolean; className?: string }) {
  const html = katex.renderToString(children, { displayMode: block, throwOnError: false, strict: 'ignore' });
  return block ? <div tabIndex={0} className={`tex-block overflow-x-auto ${className}`} dangerouslySetInnerHTML={{ __html: html }} /> : <span className={className} dangerouslySetInnerHTML={{ __html: html }} />;
}
