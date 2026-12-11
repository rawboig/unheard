export default function RawMarkup({ html }: { html: string }) {
  return <div className="react-markup-fragment" dangerouslySetInnerHTML={{ __html: html }} />;
}
