"""Writes video/qr.svg for the end card and proves it decodes to the live URL (render to PNG, decode with OpenCV)."""
import sys, segno, cv2, numpy as np, io
URL = "https://axiom-os-one.vercel.app"
here = sys.argv[1] if len(sys.argv) > 1 else "video"
q = segno.make(URL, error="m")
q.save(f"{here}/qr.svg", scale=8, border=2, dark="#171717", light="#ffffff", xmldecl=False, svgns=True)
buf = io.BytesIO(); q.save(buf, kind="png", scale=8, border=4)
img = cv2.imdecode(np.frombuffer(buf.getvalue(), np.uint8), cv2.IMREAD_GRAYSCALE)
data, _, _ = cv2.QRCodeDetector().detectAndDecode(img)
assert data == URL, f"QR decodes to {data!r}"
print("qr ok:", data)
