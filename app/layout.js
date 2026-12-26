import "./globals.css";
import { ToastProvider } from "./components/Toast";
import { ShowAmountProvider } from "./components/ShowAmountProvider";

export const metadata = {
  title: "Kapas Textiles | The Fabric of Excellence",
  description: "Kapas Textiles — The Fabric of Excellence.",
};

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <body>
        <ToastProvider>
          <ShowAmountProvider>{children}</ShowAmountProvider>
        </ToastProvider>
      </body>
    </html>
  );
}
