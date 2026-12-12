/**
 * Files on the phone: open a stored document (signed agreement, certificate, signed copy) through the share
 * sheet, pick a PDF or image to upload, and turn a printable page into a PDF.
 */
import { Platform } from "react-native";
import { File, Paths } from "expo-file-system";
import * as DocumentPicker from "expo-document-picker";
import * as ImagePicker from "expo-image-picker";
import * as Print from "expo-print";
import * as Sharing from "expo-sharing";

const safeName = (name: string) => String(name || "document").replace(/[^\w.\- ]+/g, "_").slice(0, 100) || "document";

/** A data URL from the server ("data:application/pdf;base64,…") saved to the phone and opened in the share sheet. */
export async function shareDataUrl(dataUrl: string, fileName: string) {
  const m = String(dataUrl || "").match(/^data:([^;,]+)?(;base64)?,(.*)$/s);
  if (!m) throw new Error("The file could not be read.");
  const mime = m[1] || "application/octet-stream";
  const base64 = m[2] ? m[3] : "";
  if (!base64) throw new Error("The file could not be read.");
  if (Platform.OS === "web") {
    const a = (globalThis as any).document?.createElement("a");
    if (a) {
      a.href = dataUrl;
      a.download = safeName(fileName);
      a.click();
    }
    return;
  }
  const file = new File(Paths.cache, safeName(fileName));
  file.create({ overwrite: true });
  await file.write(base64, { encoding: "base64" });
  if (!(await Sharing.isAvailableAsync())) throw new Error("Sharing is not available on this device.");
  await Sharing.shareAsync(file.uri, { mimeType: mime, dialogTitle: fileName });
}

export interface PickedFile {
  name: string;
  dataUrl: string;
  size: number;
  mimeType: string;
}

/** Lets the person pick a file; returns it as a data URL (the form the backend takes), or null if cancelled. */
export async function pickFile(opts: { types: string[]; maxBytes: number }): Promise<PickedFile | null> {
  const res = await DocumentPicker.getDocumentAsync({ type: opts.types, copyToCacheDirectory: true, multiple: false });
  if (res.canceled || !res.assets || !res.assets.length) return null;
  const a = res.assets[0];
  const mimeType = a.mimeType || guessMime(a.name);
  if (opts.types.length && !opts.types.some((t) => (t.endsWith("/*") ? mimeType.startsWith(t.slice(0, -1)) : t === mimeType))) {
    throw new Error("This kind of file cannot be uploaded here.");
  }
  if (a.size && a.size > opts.maxBytes) throw new Error(`The file is larger than ${Math.round(opts.maxBytes / 1024 / 1024)} MB.`);
  let base64 = "";
  if (Platform.OS === "web" && a.base64) {
    base64 = String(a.base64).replace(/^data:[^,]*,/, "");
  } else {
    base64 = await new File(a.uri).base64();
  }
  const size = a.size || Math.floor((base64.length * 3) / 4);
  if (size > opts.maxBytes) throw new Error(`The file is larger than ${Math.round(opts.maxBytes / 1024 / 1024)} MB.`);
  return { name: a.name, dataUrl: `data:${mimeType};base64,${base64}`, size, mimeType };
}

/** Takes a photo with the camera (signed copy, transfer proof, passport page); null if cancelled or refused. */
export async function takePhoto(opts: { maxBytes: number; name?: string }): Promise<PickedFile | null> {
  const perm = await ImagePicker.requestCameraPermissionsAsync();
  if (!perm.granted) throw new Error("Camera access is off. Allow it in the phone's settings, or choose a file.");
  const res = await ImagePicker.launchCameraAsync({ mediaTypes: ["images"], quality: 0.6, base64: true, exif: false });
  if (res.canceled || !res.assets?.length) return null;
  const a = res.assets[0];
  const mimeType = a.mimeType || "image/jpeg";
  const base64 = a.base64 || (await new File(a.uri).base64());
  const size = Math.floor((base64.length * 3) / 4);
  if (size > opts.maxBytes) throw new Error(`The photo is larger than ${Math.round(opts.maxBytes / 1024 / 1024)} MB. Try again with less detail.`);
  const name = `${opts.name || "photo"}-${new Date().toISOString().slice(0, 10)}.jpg`;
  return { name, dataUrl: `data:${mimeType};base64,${base64}`, size, mimeType };
}

function guessMime(name: string) {
  const n = String(name || "").toLowerCase();
  if (n.endsWith(".pdf")) return "application/pdf";
  if (n.endsWith(".png")) return "image/png";
  if (n.endsWith(".jpg") || n.endsWith(".jpeg")) return "image/jpeg";
  return "application/octet-stream";
}

/** A printable page (HTML) as a PDF, opened in the share sheet. */
export async function shareHtmlAsPdf(html: string, fileName: string) {
  if (Platform.OS === "web") {
    await Print.printAsync({ html });
    return;
  }
  const out = await Print.printToFileAsync({ html });
  const target = new File(Paths.cache, safeName(fileName.endsWith(".pdf") ? fileName : `${fileName}.pdf`));
  try {
    const src = new File(out.uri);
    if (target.exists) target.delete();
    src.moveSync(target);
  } catch {
    // keep the printed file where it is
    await Sharing.shareAsync(out.uri, { mimeType: "application/pdf", dialogTitle: fileName });
    return;
  }
  await Sharing.shareAsync(target.uri, { mimeType: "application/pdf", dialogTitle: fileName });
}

export const escapeHtml = (s: string) =>
  String(s || "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c] as string);
