"use client"

import {
  CircleCheckIcon,
  InfoIcon,
  Loader2Icon,
  OctagonXIcon,
  TriangleAlertIcon,
} from "lucide-react"
import { useTheme } from "next-themes"
import { Toaster as Sonner, type ToasterProps } from "sonner"

const Toaster = ({ ...props }: ToasterProps) => {
  const { theme = "system" } = useTheme()

  return (
    <Sonner
      theme={theme as ToasterProps["theme"]}
      className="toaster group"
      icons={{
        success: <CircleCheckIcon className="size-4 text-success-900" />, // Textfarbe angepasst an success-900
        info: <InfoIcon className="size-4 text-info-500" />,
        warning: <TriangleAlertIcon className="size-4 text-warning-900" />,
        error: <OctagonXIcon className="size-4 text-error-900" />,
        loading: <Loader2Icon className="size-4 animate-spin" />,
      }}
      style={
        {
          "--normal-bg": "var(--popover)",
          "--normal-text": "var(--popover-foreground)",
          "--normal-border": "var(--border)",
          "--border-radius": "var(--radius)",
        } as React.CSSProperties
      }
      offset={{ top: 'calc(24px + env(safe-area-inset-top))', right: 'calc(24px + env(safe-area-inset-right))', bottom: 'calc(24px + env(safe-area-inset-bottom))', left: 'calc(24px + env(safe-area-inset-left))' }}
      mobileOffset={{ top: 'calc(16px + env(safe-area-inset-top))', right: 'calc(16px + env(safe-area-inset-right))', bottom: 'calc(16px + max(var(--tab-bar, 0px), env(safe-area-inset-bottom)))', left: 'calc(16px + env(safe-area-inset-left))' }}
      toastOptions={{
        classNames: {
          toast: "group backdrop-blur-md"
        },
      }}
      {...props}
    />
  )
}

export { Toaster }
