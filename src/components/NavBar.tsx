"use client";

import LanguageSwitch from "./Language";
import LoginDialog from "./Login";
import ThemeSwitcher from "./ThemeSwitcher";
import DarkModeToggle from "./DarkModeToggle";
import SpaLink from "./SpaLink";
import { Calculator, Eye, EyeOff } from "lucide-react";
import { Button } from "@/components/ui/button";
import { usePublicInfo } from "@/contexts/PublicInfoContext";
import { useTheme } from "@/contexts/ThemeContext";
import { useTranslation } from "react-i18next";
import { dispatchOpenRemainingValueCalculatorEvent } from "@/lib/remainingValueEvents";
import { cn } from "@/lib/utils";

const NavBar = () => {
  const { publicInfo } = usePublicInfo();
  const { guestDisplay, hasBillingAccess, isPrivacyMode, togglePrivacyMode } = useTheme();
  const { t } = useTranslation();

  const privacyLabel = isPrivacyMode
    ? t("privacy.showBilling", { defaultValue: "显示价格与到期信息" })
    : t("privacy.hideBilling", { defaultValue: "一键隐藏价格与到期（截图防窥）" });

  return (
    <nav className="sticky top-0 z-50 w-full border-b bg-background/80 backdrop-blur-md supports-[backdrop-filter]:bg-background/65 transition-all duration-300 shadow-sm">
      <div className="container mx-auto flex h-16 md:h-18 items-center justify-between px-4">
        {/* Logo and Title */}
        <div className="flex items-center gap-2 min-w-0">
          <SpaLink href="/" className="flex items-center gap-3 hover:opacity-85 transition-all min-w-0">
            <div className="h-8 w-8 shrink-0 bg-primary rounded-lg flex items-center justify-center shadow-md shadow-primary/20">
              <span className="text-primary-foreground font-bold text-xl">K</span>
            </div>
            <span className="truncate text-xl md:text-2xl font-bold tracking-tight text-foreground drop-shadow-[0_1px_1px_rgba(0,0,0,0.06)] dark:drop-shadow-none">
              {publicInfo?.sitename}
            </span>
          </SpaLink>
        </div>

        {/* Actions */}
        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          <DarkModeToggle />
          <ThemeSwitcher />
          {hasBillingAccess && (
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className={cn(
                "h-9 w-9 transition-colors",
                isPrivacyMode && "bg-primary/12 text-primary hover:bg-primary/18 hover:text-primary"
              )}
              onClick={togglePrivacyMode}
              title={privacyLabel}
              aria-label={privacyLabel}
              aria-pressed={isPrivacyMode}
            >
              {isPrivacyMode ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            </Button>
          )}
          {guestDisplay.showPrice && guestDisplay.showExpiredAt && (
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="h-9 w-9"
              onClick={dispatchOpenRemainingValueCalculatorEvent}
              title={t("remainingValue.title", { defaultValue: "Remaining Value Calculator" })}
            >
              <Calculator className="h-4 w-4" />
              <span className="sr-only">
                {t("remainingValue.title", { defaultValue: "Remaining Value Calculator" })}
              </span>
            </Button>
          )}
          <LanguageSwitch />

          {publicInfo?.private_site ? (
            <LoginDialog
              autoOpen={publicInfo?.private_site}
              info={t("common.private_site")}
              onLoginSuccess={() => {
                window.location.reload();
              }}
            />
          ) : (
            <LoginDialog />
          )}
        </div>
      </div>
    </nav>
  );
};

export default NavBar;
