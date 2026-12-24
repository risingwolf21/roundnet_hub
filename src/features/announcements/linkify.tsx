import { Fragment } from 'react';

const URL_PATTERN = /(https?:\/\/[^\s<]+|www\.[^\s<]+)/g;
const TRAILING_PUNCTUATION = /[.,;:!?)\]]+$/;

/** Splits text into plain parts and links; punctuation right after a link stays text. */
export const splitLinks = (text: string): { text: string; href?: string }[] =>
  text.split(URL_PATTERN).flatMap((part, index) => {
    if (index % 2 === 0) return part ? [{ text: part }] : [];
    const tail = part.match(TRAILING_PUNCTUATION)?.[0] ?? '';
    const url = part.slice(0, part.length - tail.length);
    const link = { text: url, href: url.startsWith('www.') ? `https://${url}` : url };
    return tail ? [link, { text: tail }] : [link];
  });

/** Text with its web addresses as links that open in a new tab. Keep `whitespace-pre-wrap` on the parent. */
export const Linkified = ({ text }: { text: string }) => (
  <>
    {splitLinks(text).map((part, index) =>
      part.href ? (
        <a
          key={index}
          href={part.href}
          target="_blank"
          rel="noopener noreferrer"
          className="break-all text-primary underline underline-offset-2"
        >
          {part.text}
        </a>
      ) : (
        <Fragment key={index}>{part.text}</Fragment>
      )
    )}
  </>
);
