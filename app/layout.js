import "./globals.css";
import { ToastProvider } from "./components/Toast";
import { ShowAmountProvider } from "./components/ShowAmountProvider";

export const metadata = {
  title: "RIYAZ Textiles",
  description: "RIYAZ Textiles.",
  icons: {
    icon: "/riyaz-favicon-512.png",
  },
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
