// nss_read_pages.swift: text of every page of the NS Savannah archive, one JSON line per page (macOS only).
// Build: swiftc -O tools/nss_read_pages.swift -o <somewhere>/nss_read_pages     Run: nss_read_pages OUTDIR I/N FILE...
// I/N is the share of the pages this copy reads: 0/1 is all, 0/6 to 5/6 are six copies side by side.
// A page with a usable text layer keeps it ("layer"); any other page is rendered and read by Apple's Vision ("ocr").
// Pages already in OUTDIR/<folder>__<file>.<I>of<N>.jsonl are skipped, so it can be stopped and started again.
import Foundation
import PDFKit
import Vision
import ImageIO

func ocr(_ img: CGImage) throws -> (String, Double) {
  let r = VNRecognizeTextRequest(); r.recognitionLevel = .accurate; r.usesLanguageCorrection = true; r.recognitionLanguages = ["en-US"]
  try VNImageRequestHandler(cgImage: img).perform([r])
  let c = (r.results ?? []).compactMap { $0.topCandidates(1).first }
  return (c.map { $0.string }.joined(separator: "\n"), c.isEmpty ? 0 : c.map { Double($0.confidence) }.reduce(0, +) / Double(c.count))
}
func render(_ p: PDFPage) -> CGImage? {
  let b = p.bounds(for: .mediaBox), long = max(b.width, b.height); if long <= 0 { return nil }
  let k = 3000 / long, turned = p.rotation % 180 != 0
  let w = Int((turned ? b.height : b.width) * k), h = Int((turned ? b.width : b.height) * k)
  guard w > 0, h > 0, let c = CGContext(data: nil, width: w, height: h, bitsPerComponent: 8, bytesPerRow: 0, space: CGColorSpaceCreateDeviceGray(), bitmapInfo: CGImageAlphaInfo.none.rawValue) else { return nil }
  c.setFillColor(gray: 1, alpha: 1); c.fill(CGRect(x: 0, y: 0, width: w, height: h)); c.scaleBy(x: k, y: k); p.draw(with: .mediaBox, to: c)
  return c.makeImage()
}
func picture(_ u: URL) -> CGImage? {
  guard let s = CGImageSourceCreateWithURL(u as CFURL, nil) else { return nil }
  return CGImageSourceCreateThumbnailAtIndex(s, 0, [kCGImageSourceCreateThumbnailFromImageAlways: true, kCGImageSourceThumbnailMaxPixelSize: 6000, kCGImageSourceCreateThumbnailWithTransform: true] as CFDictionary)
}
let a = Array(CommandLine.arguments.dropFirst())
let share = a.count > 2 ? a[1].split(separator: "/").compactMap { Int($0) } : []
guard share.count == 2, share[1] > 0, share[0] >= 0, share[0] < share[1] else { print("Usage: nss_read_pages OUTDIR I/N FILE..."); exit(2) }
let out = URL(fileURLWithPath: a[0]); try FileManager.default.createDirectory(at: out, withIntermediateDirectories: true)
var bad = 0
for f in a.dropFirst(2) {
  let u = URL(fileURLWithPath: f), o = out.appendingPathComponent(u.deletingLastPathComponent().lastPathComponent + "__" + u.lastPathComponent + ".\(share[0])of\(share[1]).jsonl")
  var done = Set<Int>()
  if let t = try? String(contentsOf: o, encoding: .utf8) {
    let good = t.split(separator: "\n").filter { l in
      guard let j = try? JSONSerialization.jsonObject(with: Data(l.utf8)) as? [String: Any], let n = j["page"] as? Int else { return false }; done.insert(n); return true }
    try (good.joined(separator: "\n") + (good.isEmpty ? "" : "\n")).write(to: o, atomically: true, encoding: .utf8) // drops a half-written last line
  } else { FileManager.default.createFile(atPath: o.path, contents: nil) }
  let h = try FileHandle(forWritingTo: o); h.seekToEndOfFile()
  let pdf = u.pathExtension.lowercased() == "pdf" ? PDFDocument(url: u) : nil
  if u.pathExtension.lowercased() == "pdf" && pdf == nil { print("CANNOT OPEN \(u.lastPathComponent)"); bad += 1; continue }
  let n = pdf?.pageCount ?? 1; var byLayer = 0, byOcr = 0, failed = 0
  for i in 0..<n where i % share[1] == share[0] && !done.contains(i + 1) { autoreleasepool {
    var text = pdf?.page(at: i)?.string ?? "", how = "layer", conf = 1.0
    if text.filter({ $0.isLetter }).count < 60 {
      how = "ocr"
      do { guard let img = pdf != nil ? pdf!.page(at: i).flatMap(render) : picture(u) else { failed += 1; return }
        let r = try ocr(img); if r.0.count >= text.count { text = r.0; conf = r.1 } else { how = "layer" } } catch { failed += 1; return } }
    if how == "ocr" { byOcr += 1 } else { byLayer += 1 }
    let d = try! JSONSerialization.data(withJSONObject: ["page": i + 1, "pages": n, "how": how, "confidence": (conf * 100).rounded() / 100, "text": text], options: [.sortedKeys])
    h.write(d); h.write(Data("\n".utf8)) } }
  try h.close(); bad += failed
  print("\(u.lastPathComponent): \(n) pages, \(done.count) had, \(byLayer) text layer, \(byOcr) read, \(failed) failed"); fflush(stdout)
}
exit(bad > 0 ? 1 : 0)
