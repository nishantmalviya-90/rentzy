import type { Response } from 'express';
import PDFDocument from 'pdfkit';
import { db } from '../db.ts';

// The built-in PDF fonts have no rupee sign
const money = (amount: number) => `Rs. ${amount.toLocaleString('en-IN')}`;

/** Draws the invoice and streams it to the browser, so no file is ever saved on the server. */
export async function sendInvoice(orderId: number, res: Response) {
  const { rows: orders } = await db.query(
    'SELECT o.*, u.name, u.email FROM orders o JOIN users u ON u.id = o.renter_id WHERE o.id = $1', [orderId]);
  const { rows: lines } = await db.query(
    `SELECT b.*, l.title, w.name AS owner_name FROM bookings b JOIN listings l ON l.id = b.listing_id
     JOIN users w ON w.id = l.owner_id WHERE b.order_id = $1 ORDER BY b.id`, [orderId]);
  const order = orders[0]!;
  const number = `RZ-${String(orderId).padStart(5, '0')}`;

  res.set({ 'Content-Type': 'application/pdf', 'Content-Disposition': `attachment; filename="Rentzy-${number}.pdf"` });
  const doc = new PDFDocument({ size: 'A4', margin: 50 });
  doc.pipe(res);

  const band = doc.linearGradient(0, 0, 595, 0).stop(0, '#6A35E0').stop(1, '#C22F78');
  doc.rect(0, 0, 595, 96).fill(band);
  doc.save().translate(50, 24).scale(0.75).lineWidth(6.5).lineCap('round').lineJoin('round')
    .path('M17 23H46M37 13L47 23L18 43M18 43H47M18 43L27 52').stroke('#ffffff').restore();
  doc.fill('#ffffff').font('Helvetica-Bold').fontSize(24).text('Rentzy', 106, 37);
  doc.fontSize(11).font('Helvetica').text(`Invoice ${number}`, 345, 32, { width: 200, align: 'right' });
  doc.text(new Date(order.paid_at).toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Asia/Kolkata' }), 345, 50, { width: 200, align: 'right' });

  doc.fill('#22123B').fontSize(11).font('Helvetica-Bold').text('Billed to', 50, 124);
  doc.font('Helvetica').text(order.name).text(order.email);
  if (order.delivery) doc.text(order.address, { width: 260 });

  let y = Math.max(doc.y + 28, 210);
  doc.font('Helvetica-Bold').text('Item', 50, y).text('Days', 330, y, { width: 50, align: 'right' }).text('Rent', 380, y, { width: 75, align: 'right' }).text('Deposit', 460, y, { width: 85, align: 'right' });
  y += 20;
  doc.moveTo(50, y).lineTo(545, y).lineWidth(1).stroke('#D9CBEF');
  y += 12;
  for (const line of lines) {
    if (y > 660) { doc.addPage(); y = 50; }
    const days = Math.round((Date.parse(line.end_date) - Date.parse(line.start_date)) / 86_400_000) + 1;
    doc.font('Helvetica-Bold').text(line.title, 50, y, { width: 275 });
    const next = doc.y;
    doc.font('Helvetica').text(String(days), 330, y, { width: 50, align: 'right' }).text(money(line.rent), 380, y, { width: 75, align: 'right' }).text(money(line.deposit), 460, y, { width: 85, align: 'right' });
    doc.fill('#6B5A85').fontSize(9.5).text(`${line.start_date} to ${line.end_date}, rented from ${line.owner_name}`, 50, next + 2);
    doc.fill('#22123B').fontSize(11);
    y = doc.y + 14;
  }
  doc.moveTo(50, y).lineTo(545, y).stroke('#D9CBEF');
  y += 14;
  const sum = (key: string) => lines.reduce((total, line) => total + (line[key] as number), 0);
  const totals: [string, number][] = [['Rent', sum('rent')], ['Delivery', sum('delivery_fee')], [`Coupon ${order.coupon_code ?? ''}`, -sum('discount')], ['Refundable deposit', sum('deposit')]];
  for (const [label, amount] of totals.filter(([, amount]) => amount !== 0)) {
    doc.text(label, 300, y, { width: 150, align: 'right' }).text(amount < 0 ? `- ${money(-amount)}` : money(amount), 455, y, { width: 90, align: 'right' });
    y += 19;
  }
  doc.font('Helvetica-Bold').fontSize(13).text('Total paid', 300, y + 4, { width: 150, align: 'right' }).text(money(order.total), 455, y + 4, { width: 90, align: 'right' });
  doc.font('Helvetica').fontSize(9.5).fill('#6B5A85').text(`Payment ${order.payment_id}. This is a demo project: the payment was a test and no money moved.`, 50, y + 50, { width: 495 });
  doc.end();
}
