import { useState, useEffect } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Download, Smartphone, Check, ArrowLeft, QrCode } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { QRCodeSVG } from "qrcode.react";

const APP_URL = "https://easerenter.lovable.app/install";

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

const Install = () => {
  const navigate = useNavigate();
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [isInstalled, setIsInstalled] = useState(false);
  const [isIOS, setIsIOS] = useState(false);

  useEffect(() => {
    const isIOSDevice = /iPad|iPhone|iPod/.test(navigator.userAgent);
    setIsIOS(isIOSDevice);

    if (window.matchMedia("(display-mode: standalone)").matches) {
      setIsInstalled(true);
    }

    const handler = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };

    window.addEventListener("beforeinstallprompt", handler);
    return () => window.removeEventListener("beforeinstallprompt", handler);
  }, []);

  const handleInstall = async () => {
    if (!deferredPrompt) return;
    await deferredPrompt.prompt();
    const { outcome } = await deferredPrompt.userChoice;
    if (outcome === "accepted") {
      setIsInstalled(true);
    }
    setDeferredPrompt(null);
  };

  return (
    <div className="min-h-screen bg-background flex items-center justify-center p-4">
      <Card className="w-full max-w-md">
        <CardHeader className="text-center">
          <img src="/pwa-icon-192.png" alt="EASE RENTER" className="w-20 h-20 mx-auto mb-4 rounded-2xl" />
          <CardTitle className="text-2xl font-bold text-foreground">Install EASE RENTER</CardTitle>
          <p className="text-muted-foreground text-sm mt-2">
            Add EASE RENTER to your home screen for quick access, offline support, and a native app experience.
          </p>
        </CardHeader>
        <CardContent className="space-y-4">
          {isInstalled ? (
            <div className="text-center space-y-3">
              <div className="w-16 h-16 bg-accent/10 rounded-full flex items-center justify-center mx-auto">
                <Check className="w-8 h-8 text-accent" />
              </div>
              <p className="font-medium text-foreground">App is installed!</p>
              <p className="text-sm text-muted-foreground">You can now open EASE RENTER from your home screen.</p>
              <Button onClick={() => navigate("/dashboard")} className="w-full">
                Go to Dashboard
              </Button>
            </div>
          ) : isIOS ? (
            <div className="space-y-4">
              <p className="text-sm font-medium text-foreground">To install on iPhone/iPad:</p>
              <ol className="text-sm text-muted-foreground space-y-2 list-decimal list-inside">
                <li>Tap the <strong>Share</strong> button (square with arrow) in Safari</li>
                <li>Scroll down and tap <strong>"Add to Home Screen"</strong></li>
                <li>Tap <strong>"Add"</strong> to confirm</li>
              </ol>
              <div className="flex flex-col items-center gap-2 pt-2">
                <QRCodeSVG value={APP_URL} size={160} bgColor="transparent" fgColor="currentColor" className="text-foreground" />
                <p className="text-xs text-muted-foreground">Scan to open on another device</p>
              </div>
              <Button variant="outline" onClick={() => navigate("/")} className="w-full">
                <ArrowLeft className="w-4 h-4 mr-2" /> Back to Home
              </Button>
            </div>
          ) : deferredPrompt ? (
            <div className="space-y-3">
              <Button onClick={handleInstall} className="w-full" size="lg">
                <Download className="w-5 h-5 mr-2" /> Install App
              </Button>
              <div className="flex flex-col items-center gap-2 pt-2">
                <QRCodeSVG value={APP_URL} size={160} bgColor="transparent" fgColor="currentColor" className="text-foreground" />
                <p className="text-xs text-muted-foreground">Or scan to install on your phone</p>
              </div>
              <Button variant="outline" onClick={() => navigate("/")} className="w-full">
                <ArrowLeft className="w-4 h-4 mr-2" /> Back to Home
              </Button>
            </div>
          ) : (
            <div className="space-y-4">
              <div className="flex items-center gap-3 p-3 rounded-lg bg-muted">
                <Smartphone className="w-5 h-5 text-primary" />
                <p className="text-sm text-muted-foreground">
                  Open this page in Chrome or Edge and tap <strong>"Install"</strong> in the browser menu.
                </p>
              </div>
              <div className="flex flex-col items-center gap-2 pt-2">
                <QRCodeSVG value={APP_URL} size={180} bgColor="transparent" fgColor="currentColor" className="text-foreground" />
                <p className="text-xs text-muted-foreground">Scan this QR code with your phone to install</p>
              </div>
              <Button variant="outline" onClick={() => navigate("/")} className="w-full">
                <ArrowLeft className="w-4 h-4 mr-2" /> Back to Home
              </Button>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
};

export default Install;
