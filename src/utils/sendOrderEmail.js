import nodemailer from "nodemailer";

const transporter = nodemailer.createTransport({
  host: process.env.SMTP_HOST || "smtp.gmail.com",
  port: Number(process.env.SMTP_PORT) || 587,
  secure: process.env.SMTP_SECURE === "true", // true for port 465, false for 587
  auth: {
    user: process.env.SMTP_USER,
    pass: process.env.SMTP_PASS,
  },
});

export async function sendOrderStatusEmail(order, status) {
  if (!order?.customerEmail) return;

  const isAccepted = status === "accepted";
  const orderIdShort = order._id.toString().slice(-6).toUpperCase();

  const subject = isAccepted
    ? `Order Accepted (#${orderIdShort}) — ${order.itemName}`
    : `Order Rejected (#${orderIdShort}) — ${order.itemName}`;

  const html = `
    <div style="font-family: Arial, sans-serif; line-height: 1.6; color: #111;">
      <h2>PizzaHub Order Update</h2>
      <p>Hi ${order.customerName || "Customer"},</p>
      <p>
        Your order for <strong>${order.itemName}</strong> (Order <strong>#${orderIdShort}</strong>)
        has been <strong>${status}</strong> by <strong>${order.vendorName || "the vendor"}</strong>.
      </p>
      <ul>
        <li><strong>Status:</strong> ${status.toUpperCase()}</li>
        <li><strong>Delivery Date:</strong> ${order.deliveryDate}</li>
        <li><strong>Delivery Address:</strong> ${order.deliveryAddress}</li>
        <li><strong>Price:</strong> $${Number(order.price || 0).toFixed(2)}</li>
      </ul>
      <p>
        ${
          isAccepted
            ? "Your order is confirmed and being prepared."
            : "Unfortunately, this order could not be fulfilled."
        }
      </p>
    </div>
  `;

  await transporter.sendMail({
    from: process.env.EMAIL_FROM || `"PizzaHub" <${process.env.SMTP_USER}>`,
    to: order.customerEmail,
    subject,
    html,
  });
}