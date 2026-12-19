import './globals.css';

export const metadata = {
  title: 'DocQA — AI Document Q&A (RAG)',
  description:
    'Upload PDFs, Markdown or text files and ask questions. Every answer cites the source passages.',
};

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
