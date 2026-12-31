// DOCX → Markdown, με το mammoth (δίνει HTML) και τον δικό μας html.js.
import { htmlToMd } from './html.js';
export async function convertDocx(mammoth, data) {
  const { value } = await mammoth.convertToHtml({ arrayBuffer: data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength) }, {
    styleMap: ["p[style-name='Title'] => h1:fresh", "p[style-name='Subtitle'] => h2:fresh", "strike => s"],
    convertImage: mammoth.images.imgElement(async () => ({ src: '' })),
  });
  return htmlToMd(value);
}
