// Clean up any legacy localStorage token from earlier versions
try {
  if (typeof window !== 'undefined' && window.localStorage.getItem('semerkand_admin_token')) {
    window.localStorage.removeItem('semerkand_admin_token');
  }
} catch {
  // Ignore storage access errors
}

export async function apiFetch<T = any>(
  url: string,
  options: RequestInit = {},
  _requireAuth = false
): Promise<T> {
  const headers: Record<string, string> = {
    'X-Requested-With': 'XMLHttpRequest',
    ...(options.headers as Record<string, string>),
  };

  if (!(options.body instanceof FormData) && !headers['Content-Type']) {
    headers['Content-Type'] = 'application/json';
  }

  const res = await fetch(url, {
    ...options,
    headers,
    credentials: 'same-origin',
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(data.error || `İstek başarısız (${res.status})`) as Error & {
      status?: number;
    };
    err.status = res.status;
    throw err;
  }
  return data as T;
}

// Defense-in-depth client HTML sanitizer using browser DOMParser (used with server-side sanitization)
const SAFE_TAGS = new Set([
  'P',
  'BR',
  'H1',
  'H2',
  'H3',
  'H4',
  'H5',
  'H6',
  'STRONG',
  'B',
  'EM',
  'I',
  'U',
  'UL',
  'OL',
  'LI',
  'BLOCKQUOTE',
  'HR',
  'A',
  'SPAN',
  'DIV',
]);

export function sanitizeClientHtml(rawHtml: string): string {
  if (!rawHtml) return '';
  if (typeof DOMParser === 'undefined') return '';
  const doc = new DOMParser().parseFromString(rawHtml, 'text/html');

  const cleanNode = (node: Node): void => {
    const children = Array.from(node.childNodes);
    for (const child of children) {
      if (child.nodeType === Node.ELEMENT_NODE) {
        const el = child as HTMLElement;
        const tag = el.tagName.toUpperCase();
        if (
          tag === 'SCRIPT' ||
          tag === 'STYLE' ||
          tag === 'IFRAME' ||
          tag === 'OBJECT' ||
          tag === 'EMBED' ||
          tag === 'SVG' ||
          tag === 'FORM'
        ) {
          el.remove();
          continue;
        }
        if (!SAFE_TAGS.has(tag)) {
          // Unwrap unknown tags safely, keeping text
          const parent = el.parentNode;
          if (parent) {
            while (el.firstChild) parent.insertBefore(el.firstChild, el);
            el.remove();
          }
          continue;
        }
        // Strip all attributes except safe href on <a>
        for (const attr of Array.from(el.attributes)) {
          if (tag === 'A' && attr.name.toLowerCase() === 'href') {
            const val = attr.value.trim();
            const safe =
              (val.startsWith('/') && !val.startsWith('//')) ||
              /^https?:\/\//i.test(val) ||
              /^mailto:/i.test(val) ||
              /^tel:/i.test(val);
            if (!safe) {
              el.removeAttribute(attr.name);
            } else if (/^https?:\/\//i.test(val)) {
              el.setAttribute('target', '_blank');
              el.setAttribute('rel', 'noopener noreferrer');
            }
          } else if (!(tag === 'A' && (attr.name === 'target' || attr.name === 'rel'))) {
            el.removeAttribute(attr.name);
          }
        }
        cleanNode(el);
      } else if (child.nodeType === Node.COMMENT_NODE) {
        child.remove();
      }
    }
  };

  cleanNode(doc.body);
  return doc.body.innerHTML;
}

export function getTodayDayIndex(): number {
  // JS: 0=Sunday, 1=Monday..6=Saturday -> Our index: 0=Pazartesi..6=Pazar
  const jsDay = new Date().getDay();
  return jsDay === 0 ? 6 : jsDay - 1;
}

export function getCurrentHHMM(): string {
  const now = new Date();
  return `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
}

export function isSlotNow(startTime: string, endTime: string, nowHHMM: string): boolean {
  if (endTime <= startTime) {
    return nowHHMM >= startTime || nowHHMM < endTime;
  }
  return nowHHMM >= startTime && nowHHMM < endTime;
}
