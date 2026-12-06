import { Badge, type BadgeColor } from "@/components/ui/badge";
import { Flex } from "@/components/ui/flex";
import { cn } from "@/lib/utils";
import { resolveExpireTimestamp } from "@/utils/unitHelper";
import { useTranslation } from "react-i18next";

const tagColors: BadgeColor[] = [
  "ruby",
  "gray",
  "gold",
  "bronze",
  "brown",
  "yellow",
  "amber",
  "orange",
  "tomato",
  "red",
  "crimson",
  "pink",
  "plum",
  "purple",
  "violet",
  "iris",
  "indigo",
  "blue",
  "cyan",
  "teal",
  "jade",
  "green",
  "grass",
  "lime",
  "mint",
  "sky",
];

function isBadgeColor(color: string): color is BadgeColor {
  return tagColors.includes(color as BadgeColor);
}

const PriceTags = ({
  price = 0,
  billing_cycle = 30,
  currency = "￥",
  expired_at = "",
  tags = "",
  ip4 = "",
  ip6 = "",
  showPrice = true,
  showExpiredAt = true,
  compact = false,
  maxCustomTags = compact ? 3 : undefined,
  className,
  gap = "1",
  wrap = "wrap",
  ...props
}: {
  expired_at?: string | number;
  price?: number;
  billing_cycle?: number;
  currency?: string;
  tags?: string;
  ip4?: any;
  ip6?: any;
  showPrice?: boolean;
  showExpiredAt?: boolean;
  compact?: boolean;
  maxCustomTags?: number;
} & React.ComponentProps<typeof Flex>) => {
  const [t] = useTranslation();
  const badgeClassName = cn(
    "px-2 py-0.5 text-xs leading-tight",
    compact &&
      "h-5 min-w-0 max-w-[5.5rem] shrink-0 px-1.5 py-0 text-[10px] leading-none"
  );
  const labelClassName = cn(
    "text-xs",
    compact && "block min-w-0 truncate text-[10px] leading-none"
  );
  const containerClassName = cn(
    compact && "min-w-0 max-w-full content-center gap-y-1",
    className
  );

  const shouldShowPrice = Boolean(showPrice && price !== 0 && price !== undefined);
  const expireTs = resolveExpireTimestamp(expired_at);
  const shouldShowExpiredAt = Boolean(showExpiredAt && expireTs !== null);

  const cycleText = (() => {
    if (billing_cycle >= 27 && billing_cycle <= 32) return t("common.monthly");
    if (billing_cycle >= 87 && billing_cycle <= 95) return t("common.quarterly");
    if (billing_cycle >= 175 && billing_cycle <= 185) return t("common.semi_annual");
    if (billing_cycle >= 360 && billing_cycle <= 370) return t("common.annual");
    if (billing_cycle >= 720 && billing_cycle <= 750) return t("common.biennial");
    if (billing_cycle >= 1080 && billing_cycle <= 1150) return t("common.triennial");
    if (billing_cycle >= 1800 && billing_cycle <= 1850) return t("common.quinquennial");
    if (billing_cycle === -1) return t("common.once");
    if (billing_cycle > 0) return `${billing_cycle} ${t("nodeCard.time_day")}`;
    return "";
  })();

  const priceDisplay =
    price === -1
      ? t("common.free")
      : cycleText
        ? `${currency}${price}/${cycleText}`
        : `${currency}${price}`;

  const diffDays =
    expireTs !== null
      ? Math.ceil((expireTs - Date.now()) / (1000 * 60 * 60 * 24))
      : null;

  return (
    <Flex {...props} gap={gap} wrap={wrap} className={containerClassName}>
      {Boolean(ip4) && (
        <Badge variant="outline" className={badgeClassName}>
          <span
            className={cn(
              "flex justify-center items-center gap-1 text-xs",
              compact && "text-[10px] leading-none"
            )}
          >
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 shrink-0" />
            V4
          </span>
        </Badge>
      )}

      {Boolean(ip6) && (
        <Badge variant="outline" className={badgeClassName}>
          <span
            className={cn(
              "flex justify-center items-center gap-1 text-xs",
              compact && "text-[10px] leading-none"
            )}
          >
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 shrink-0" />
            V6
          </span>
        </Badge>
      )}

      {shouldShowPrice && (
        <Badge color="iris" variant="outline" className={badgeClassName}>
          <span className={labelClassName}>{priceDisplay}</span>
        </Badge>
      )}

      {shouldShowExpiredAt && diffDays !== null && (
        <Badge
          color={diffDays <= 7 ? "red" : diffDays <= 15 ? "orange" : "green"}
          variant="outline"
          className={badgeClassName}
        >
          <span className={labelClassName}>
            {diffDays <= 0
              ? t("common.expired")
              : diffDays > 36500
                ? t("common.long_term")
                : t("common.expired_in", { days: diffDays })}
          </span>
        </Badge>
      )}

      <CustomTags tags={tags} compact={compact} maxVisible={maxCustomTags} />
    </Flex>
  );
};

const CustomTags = ({
  tags,
  compact = false,
  maxVisible,
}: {
  tags?: string;
  compact?: boolean;
  maxVisible?: number;
}) => {
  if (!tags || tags.trim() === "") {
    return null;
  }
  const tagList = tags
    .split(";")
    .map((tag) => tag.trim())
    .filter(Boolean);

  const parseTagWithColor = (tag: string) => {
    const colorMatch = tag.match(/<(\w+)>$/);
    if (colorMatch) {
      const color = colorMatch[1].toLowerCase();
      const text = tag.replace(/<\w+>$/, "").trim();
      if (isBadgeColor(color)) {
        return { text, color };
      }
    }
    return { text: tag, color: null };
  };

  const parsedTags = tagList.map(parseTagWithColor);
  const visibleTags =
    compact && maxVisible ? parsedTags.slice(0, maxVisible) : parsedTags;
  const hiddenCount = parsedTags.length - visibleTags.length;
  const hiddenTitle =
    hiddenCount > 0
      ? parsedTags
          .slice(visibleTags.length)
          .map(({ text }) => text)
          .join(", ")
      : undefined;

  return (
    <>
      {visibleTags.map(({ text, color }, index) => {
        const badgeColor = color || tagColors[index % tagColors.length];

        return (
          <Badge
            key={index}
            color={badgeColor}
            variant="outline"
            className={cn(
              "px-2 py-0.5 text-xs leading-tight",
              compact &&
                "h-5 min-w-0 max-w-[4.75rem] shrink px-1.5 py-0 text-[10px] leading-none"
            )}
            title={text}
          >
            <span
              className={cn(
                "text-xs",
                compact && "block min-w-0 truncate text-[10px] leading-none"
              )}
            >
              {text}
            </span>
          </Badge>
        );
      })}
      {hiddenCount > 0 && (
        <Badge
          variant="outline"
          className="h-5 shrink-0 border-muted-foreground/25 bg-muted/50 px-1.5 py-0 text-[10px] leading-none text-muted-foreground"
          title={hiddenTitle}
        >
          <span className="text-[10px] leading-none">+{hiddenCount}</span>
        </Badge>
      )}
    </>
  );
};

export default PriceTags;
