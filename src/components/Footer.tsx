"use client";

import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { useRPC2Call } from "@/contexts/RPC2Context";
import { usePublicInfo } from "@/contexts/PublicInfoContext";
import { Github, Heart, Server } from "lucide-react";
import themeMetadata from "../../komari-theme.json";

const Footer = () => {
  const { t } = useTranslation();
  const { publicInfo } = usePublicInfo();
  const [versionInfo, setVersionInfo] = useState<{ hash: string; version: string } | null>(null);
  const { call } = useRPC2Call();

  useEffect(() => {
    const fetchVersionInfo = async () => {
      try {
        const data = await call<Record<string, never>, { hash?: string; version?: string }>(
          "common:getVersion"
        );
        setVersionInfo({
          hash: data?.hash ? data.hash.slice(0, 7) : "",
          version: data?.version || "",
        });
      } catch {
        // Guests may not have access to version endpoint; ignore silently
      }
    };

    void fetchVersionInfo();
  }, [call]);

  const siteTitle = publicInfo?.sitename?.trim() || "Komari Monitor";
  const rawDesc = publicInfo?.description?.trim();
  const siteDesc =
    rawDesc && rawDesc !== "A simple server monitor tool."
      ? rawDesc
      : t("footer.tagline", {
          defaultValue: "简约、直观的实时服务器状态监控面板",
        });

  return (
    <footer className="border-t bg-card/45 backdrop-blur-md">
      <div className="container mx-auto px-4 py-6">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 items-center">
          {/* Left: User's Site Identity */}
          <div className="flex flex-col items-center md:items-start gap-2">
            <div className="flex items-center gap-2.5">
              <div className="h-7 w-7 bg-primary rounded-lg flex items-center justify-center shadow-sm shadow-primary/20">
                <Server className="h-3.5 w-3.5 text-primary-foreground" />
              </div>
              <span className="text-base font-bold tracking-tight text-foreground">
                {siteTitle}
              </span>
            </div>
            <p className="text-xs text-muted-foreground text-center md:text-left max-w-xs leading-relaxed">
              {siteDesc}
            </p>
          </div>

          {/* Center: Powered By AtomBoyC / Komari-Next-Plus */}
          <div className="flex flex-col items-center gap-1.5 text-center">
            <h4 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              Powered By
            </h4>
            <a
              href={themeMetadata.url || "https://github.com/AtomBoyC/komari-theme-next-plus"}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-2 text-sm font-semibold text-foreground hover:text-primary transition-colors group"
            >
              <Github className="h-4 w-4 group-hover:scale-110 transition-transform" />
              <span>Komari-Next-Plus</span>
            </a>
            <div className="flex items-center gap-1 text-xs text-muted-foreground justify-center">
              <span>Crafted with</span>
              <Heart className="h-3 w-3 text-rose-500 fill-rose-500" />
              <span>by</span>
              <a
                href="https://github.com/AtomBoyC"
                target="_blank"
                rel="noreferrer"
                className="font-medium text-foreground/85 hover:text-primary transition-colors"
              >
                {themeMetadata.author || "AtomBoyC"}
              </a>
            </div>
          </div>

          {/* Right: Clean Version Info (only shows non-empty fields!) */}
          <div className="flex flex-col items-center md:items-end gap-1.5 text-xs text-muted-foreground">
            <div className="flex items-center gap-2">
              <span className="font-medium text-foreground/85">Theme:</span>
              <a
                href={themeMetadata.url || "https://github.com/AtomBoyC/komari-theme-next-plus"}
                target="_blank"
                rel="noreferrer"
                className="px-1.5 py-0.5 bg-muted/70 rounded font-mono text-[11px] text-foreground/85 hover:text-primary transition-colors"
              >
                v{themeMetadata.version}
              </a>
            </div>
            {versionInfo?.version && (
              <div className="flex items-center gap-2">
                <span className="font-medium text-foreground/85">Komari:</span>
                <span className="font-mono">{versionInfo.version}</span>
                {versionInfo.hash && (
                  <code className="px-1.5 py-0.5 bg-muted/70 rounded font-mono text-[10px]">
                    {versionInfo.hash}
                  </code>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    </footer>
  );
};

export default Footer;
