import mammoth from "mammoth";
import * as XLSX from "xlsx";

export interface ExtractedFileResult {
  extractedText: string;
  isImage: boolean;
  imageBase64?: string;
  imageMimeType?: string;
}

export async function extractFileContent(
  buffer: Buffer,
  fileName: string,
  mimeType: string
): Promise<ExtractedFileResult> {
  const lower = fileName.toLowerCase();

  // Images
  if (
    mimeType.startsWith("image/") ||
    /\.(png|jpe?g|webp|gif)$/.test(lower)
  ) {
    return {
      extractedText: `[Image file: ${fileName}]`,
      isImage: true,
      imageBase64: buffer.toString("base64"),
      imageMimeType: mimeType || "image/png",
    };
  }

  // PDF via unpdf (serverless-friendly)
  if (mimeType === "application/pdf" || lower.endsWith(".pdf")) {
    const { extractText } = await import("unpdf");
    const result = await extractText(new Uint8Array(buffer), { mergePages: true });
    const text = Array.isArray(result.text)
      ? result.text.join("\n")
      : String(result.text || "");
    return {
      extractedText: text.trim().slice(0, 60_000) || "No selectable text found in PDF.",
      isImage: false,
    };
  }

  // Word (.docx) via mammoth
  if (
    mimeType ===
      "application/vnd.openxmlformats-officedocument.wordprocessingml.document" ||
    lower.endsWith(".docx")
  ) {
    const res = await mammoth.extractRawText({ buffer });
    return {
      extractedText: res.value.trim().slice(0, 60_000) || "Empty Word document.",
      isImage: false,
    };
  }

  // Excel (.xlsx, .xls, .csv) via xlsx
  if (
    mimeType.includes("spreadsheet") ||
    mimeType.includes("excel") ||
    /\.(xlsx|xls|csv)$/.test(lower)
  ) {
    const workbook = XLSX.read(buffer, { type: "buffer" });
    const parts: string[] = [];
    for (const sheetName of workbook.SheetNames.slice(0, 10)) {
      const sheet = workbook.Sheets[sheetName];
      const csv = XLSX.utils.sheet_to_csv(sheet);
      parts.push(`--- Sheet: ${sheetName} ---\n${csv}`);
    }
    return {
      extractedText: parts.join("\n\n").trim().slice(0, 60_000) || "Empty spreadsheet.",
      isImage: false,
    };
  }

  // Plain text / JSON / Markdown / Code
  return {
    extractedText: buffer.toString("utf8").trim().slice(0, 60_000),
    isImage: false,
  };
}
