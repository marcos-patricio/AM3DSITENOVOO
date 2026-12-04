export const validId = (value: string) =>
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
    value,
  );
export function downloadName(name: string, format: string): string {
  const safe =
    name
      .replace(/[\x00-\x1f\x7f/\\"<>:|?*]/g, "")
      .trim()
      .slice(0, 180) || "modelo";
  return safe.toLowerCase().endsWith(`.${format}`) ? safe : `${safe}.${format}`;
}
export async function validateUpload(
  file: File,
  image: boolean,
  limitMiB = image ? 8 : 50,
): Promise<string> {
  const ext = file.name.split(".").pop()?.toLowerCase() || "";
  if (
    !(image ? ["jpg", "jpeg", "png", "webp"] : ["stl", "3mf", "zip"]).includes(
      ext,
    )
  )
    throw new Error(
      "Formato não permitido. Use JPG, PNG, WEBP ou STL, 3MF, ZIP.",
    );
  if (!file.size || file.size > limitMiB * 1024 * 1024)
    throw new Error(`O limite é ${limitMiB} MB por arquivo.`);
  const bytes = new Uint8Array(await file.slice(0, 512).arrayBuffer());
  const ascii = new TextDecoder().decode(bytes);
  if (image) {
    const valid =
      ext === "png"
        ? bytes[0] === 137 && ascii.slice(1, 4) === "PNG"
        : ext === "webp"
          ? ascii.startsWith("RIFF") && ascii.slice(8, 12) === "WEBP"
          : bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255;
    if (!valid)
      throw new Error("O conteúdo da imagem não corresponde à extensão.");
  } else if (ext === "zip" || ext === "3mf") {
    if (!(
      bytes[0] === 80 &&
      bytes[1] === 75 &&
      [3, 5, 7].includes(bytes[2]) &&
      [4, 6, 8].includes(bytes[3])
    ))
      throw new Error("Arquivo ZIP/3MF inválido.");
  } else {
    const triangles =
      bytes.length >= 84 ? new DataView(bytes.buffer).getUint32(80, true) : -1;
    const binary = triangles >= 0 && 84 + triangles * 50 === file.size;
    if (!binary && !/^\s*solid(?:\s|$)/i.test(ascii))
      throw new Error("O arquivo não parece ser um STL válido.");
  }
  return ext;
}
