import React from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import rehypeSanitize from 'rehype-sanitize';
import rehypeHighlight from 'rehype-highlight';
import type { Citation } from '@/types/chat';
import CodeBlock from './CodeBlock';

interface Props {
  content: string;
  citationMap?: Map<string, Citation>;
  onCitationEnter?: (e: React.MouseEvent, chunkId: string) => void;
  onCitationLeave?: () => void;
}

const CITE_REGEX = /\[\[(chunk-[a-zA-Z0-9-]+)\]\]/g;

function processContent(content: string, citationMap?: Map<string, Citation>): string {
  if (!citationMap || citationMap.size === 0) return content;
  return content.replace(CITE_REGEX, (_, id) => {
    const citation = citationMap.get(id);
    return citation ? `[${citation.index}](#ref-${id})` : '';
  });
}

const MarkdownRenderer: React.FC<Props> = ({
  content,
  citationMap,
  onCitationEnter,
  onCitationLeave
}) => {
  return (
    <ReactMarkdown
      remarkPlugins={[remarkGfm]}
      rehypePlugins={[rehypeSanitize, rehypeHighlight]}
      components={{
        code({ className, children, ...props }) {
          // inline code in Markdown passes `inline` via node?.data; detect by className absence
          const language = /language-(\w+)/.exec(className || '')?.[1] || '';
          const codeString = String(children).replace(/\n$/, '');

          // Block code: has language-xxx class from rehype-highlight
          if (className?.includes('language-') || language) {
            return <CodeBlock language={language} code={codeString} />;
          }

          // Inline code
          return (
            <code className="inline-code" {...props}>
              {children}
            </code>
          );
        },
        a({ href, children, ...props }) {
          if (href && href.startsWith('#ref-chunk-')) {
            const chunkId = href.slice(5);
            return (
              <sup
                className="citation-badge"
                data-chunk={chunkId}
                onMouseEnter={(e) => onCitationEnter?.(e, chunkId)}
                onMouseLeave={() => onCitationLeave?.()}
              >
                {children}
              </sup>
            );
          }
          return (
            <a href={href} target="_blank" rel="noopener noreferrer" {...props}>
              {children}
            </a>
          );
        },
        table({ children }) {
          return <div className="table-scroll"><table>{children}</table></div>;
        },
        img({ src, alt, ...props }) {
          return <img src={src} alt={alt} loading="lazy" {...props} />;
        }
      }}
    >
      {processContent(content, citationMap)}
    </ReactMarkdown>
  );
};

export default React.memo(MarkdownRenderer);
