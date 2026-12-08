import type { AnchorHTMLAttributes } from 'react';

/** next/link stand-in for the standalone preview bundle: a plain anchor. */
export default function Link({ href, ...rest }: AnchorHTMLAttributes<HTMLAnchorElement> & { href: string }) {
  return <a href={href} {...rest} />;
}
