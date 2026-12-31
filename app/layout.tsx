import type React from "react"
import type { Metadata, Viewport } from "next"
import { JetBrains_Mono, Noto_Sans_SC } from "next/font/google"
import "./globals.css"

const notoSans = Noto_Sans_SC({
  weight: ["400", "500", "600"],
  variable: "--font-noto",
  preload: false,
})

const jetbrainsMono = JetBrains_Mono({
  subsets: ["latin"],
  variable: "--font-jetbrains",
})

export const metadata: Metadata = {
  title: "SEEDHCI · The HCI Seed Tree",
  description: "Hopes, ideas and reflections about HCI, planted by visitors in VR. Shake the tree, wait for the wind, and pick a seed to read one.",
  generator: "v0.app",
}

export const viewport: Viewport = {
  themeColor: "#070b17",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
}

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode
}>) {
  return (
    <html lang="en" className="bg-background">
      <body className={`${notoSans.variable} ${jetbrainsMono.variable} font-sans antialiased`}>
        {children}
      </body>
    </html>
  )
}
