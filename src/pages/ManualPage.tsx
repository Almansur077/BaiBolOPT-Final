import { useCallback } from 'react';
import { BookOpen } from 'lucide-react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import type { Components } from 'react-markdown';
import Layout from '../components/Layout';
import manualContent from '../../docs/USER_GUIDE.md?raw';

function slugify(text: string): string {
  return String(text)
    .replace(/\.\s*/g, '-')
    .replace(/\s+/g, '-')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}-]/gu, '')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '');
}

const TOC_ITEMS = [
  { id: '1-введение', label: '1. Введение' },
  { id: '2-начало-работы', label: '2. Начало работы' },
  { id: '3-работа-для-клиентов-и-гостей', label: '3. Работа для клиентов и гостей' },
  { id: '4-панель-управления', label: '4. Панель управления' },
  { id: '5-настройки-магазина', label: '5. Настройки магазина' },
  { id: '6-интеграции-и-дополнительные-возможности', label: '6. Интеграции и дополнительные возможности' },
  { id: '7-часто-задаваемые-вопросы', label: '7. Часто задаваемые вопросы' },
  { id: '8-связь-с-приложением', label: '8. Связь с приложением' },
];

export default function ManualPage() {
  const scrollToSection = useCallback((id: string) => {
    const el = document.getElementById(id);
    el?.scrollIntoView({ behavior: 'smooth' });
  }, []);

  const getHeadingSlug = useCallback((children: React.ReactNode): string => {
    const text = Array.isArray(children)
      ? children.map((c) => (typeof c === 'string' ? c : (c as React.ReactElement)?.props?.children ?? '')).join('')
      : String(children ?? '');
    return slugify(text);
  }, []);

  const components: Components = {
    h1: ({ children, ...props }) => {
      const id = getHeadingSlug(children);
      return (
        <h1 id={id} className="scroll-mt-24 text-2xl font-bold text-gray-900 mt-8 mb-4 first:mt-0" {...props}>
          {children}
        </h1>
      );
    },
    h2: ({ children, ...props }) => {
      const id = getHeadingSlug(children);
      return (
        <h2 id={id} className="scroll-mt-24 text-xl font-semibold text-gray-800 mt-6 mb-3" {...props}>
          {children}
        </h2>
      );
    },
    h3: ({ children, ...props }) => {
      const id = getHeadingSlug(children);
      return (
        <h3 id={id} className="scroll-mt-24 text-lg font-medium text-gray-800 mt-4 mb-2" {...props}>
          {children}
        </h3>
      );
    },
    p: ({ children, ...props }) => (
      <p className="text-gray-600 leading-relaxed mb-4" {...props}>
        {children}
      </p>
    ),
    ul: ({ children, ...props }) => (
      <ul className="list-disc list-inside text-gray-600 space-y-1 mb-4 pl-2" {...props}>
        {children}
      </ul>
    ),
    ol: ({ children, ...props }) => (
      <ol className="list-decimal list-inside text-gray-600 space-y-1 mb-4 pl-2" {...props}>
        {children}
      </ol>
    ),
    li: ({ children, ...props }) => (
      <li className="ml-2" {...props}>
        {children}
      </li>
    ),
    table: ({ children, ...props }) => (
      <div className="overflow-x-auto my-4">
        <table className="min-w-full border border-gray-200 rounded-lg overflow-hidden" {...props}>
          {children}
        </table>
      </div>
    ),
    thead: ({ children, ...props }) => (
      <thead className="bg-gray-50" {...props}>
        {children}
      </thead>
    ),
    th: ({ children, ...props }) => (
      <th className="px-4 py-2 text-left text-sm font-semibold text-gray-700 border-b border-gray-200" {...props}>
        {children}
      </th>
    ),
    td: ({ children, ...props }) => (
      <td className="px-4 py-2 text-sm text-gray-600 border-b border-gray-100" {...props}>
        {children}
      </td>
    ),
    tr: ({ children, ...props }) => (
      <tr className="hover:bg-gray-50/50" {...props}>
        {children}
      </tr>
    ),
    a: ({ href, children, ...props }) =>
      href?.startsWith('#') ? (
        <a
          href={href}
          onClick={(e) => {
            e.preventDefault();
            const id = href.slice(1);
            scrollToSection(id);
          }}
          className="text-primary-600 hover:text-primary-700 hover:underline"
          {...props}
        >
          {children}
        </a>
      ) : (
        <a href={href} target="_blank" rel="noopener noreferrer" className="text-primary-600 hover:underline" {...props}>
          {children}
        </a>
      ),
    hr: () => <hr className="my-6 border-gray-200" />,
    strong: ({ children, ...props }) => (
      <strong className="font-semibold text-gray-800" {...props}>
        {children}
      </strong>
    ),
  };

  return (
    <Layout>
      <div className="p-4 sm:p-6 lg:p-8 max-w-4xl mx-auto">
        <div className="flex items-center gap-3 mb-6">
          <BookOpen className="w-8 h-8 text-primary-600" />
          <h1 className="text-2xl font-bold text-gray-900">Руководство пользователя</h1>
        </div>

        <div className="mb-6 bg-gray-50 rounded-xl border border-gray-200 p-4">
          <h2 className="text-sm font-semibold text-gray-700 mb-3">Содержание</h2>
          <nav className="flex flex-wrap gap-x-4 gap-y-1">
            {TOC_ITEMS.map(({ id, label }) => (
              <button
                key={id}
                type="button"
                onClick={() => scrollToSection(id)}
                className="text-sm text-primary-600 hover:text-primary-700 hover:underline"
              >
                {label}
              </button>
            ))}
          </nav>
        </div>

        <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-6 sm:p-8">
          <ReactMarkdown remarkPlugins={[remarkGfm]} components={components}>
            {manualContent}
          </ReactMarkdown>
        </div>
      </div>
    </Layout>
  );
}
