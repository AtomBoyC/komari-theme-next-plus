"use client";

import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { AlertTriangle, X } from "lucide-react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { useLiveData } from "@/contexts/LiveDataContext";

const HTTP_WARN_DISMISSED_KEY = "komari-dismiss-http-warn";

/**
 * Client-only component that displays callout alerts.
 */
export function Callouts() {
  const [t] = useTranslation();
  const { showCallout } = useLiveData();
  const [mounted, setMounted] = useState(false);
  const [isSecure, setIsSecure] = useState(true);
  const [httpDismissed, setHttpDismissed] = useState(false);

  useEffect(() => {
    setMounted(true);
    if (typeof window !== "undefined") {
      setIsSecure(
        Boolean(window.isSecureContext) || window.location.protocol === "https:"
      );
      try {
        setHttpDismissed(window.sessionStorage.getItem(HTTP_WARN_DISMISSED_KEY) === "1");
      } catch {
        // Ignore storage restrictions
      }
    }
  }, []);

  if (!mounted) {
    return null;
  }

  const showHttpWarning = !isSecure && !httpDismissed;
  const showRpcWarning = !showCallout;

  if (!showHttpWarning && !showRpcWarning) {
    return null;
  }

  return (
    <div className="flex flex-col gap-2">
      {showHttpWarning && (
        <Alert variant="destructive" className="bg-destructive/5 pr-10">
          <AlertTriangle className="h-4 w-4" />
          <AlertTitle>{t("warn_https")}</AlertTitle>
          <AlertDescription>
            {t("warn_https_desc", "You are using an insecure connection.")}
          </AlertDescription>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="absolute right-2 top-2 h-7 w-7 text-destructive/70 hover:text-destructive"
            onClick={() => {
              setHttpDismissed(true);
              try {
                window.sessionStorage.setItem(HTTP_WARN_DISMISSED_KEY, "1");
              } catch {
                // Ignore
              }
            }}
            aria-label={t("close", { defaultValue: "Close" })}
          >
            <X className="h-3.5 w-3.5" />
          </Button>
        </Alert>
      )}
      {showRpcWarning && (
        <Alert variant="destructive" className="bg-destructive/5">
          <AlertTriangle className="h-4 w-4" />
          <AlertTitle>{t("warn_websocket")}</AlertTitle>
          <AlertDescription>
            {t("warn_websocket_desc", "RPC2 connection failed.")}
          </AlertDescription>
        </Alert>
      )}
    </div>
  );
}
