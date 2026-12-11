"use client";

import { useState, useEffect, useCallback } from "react";

type FullscreenElement = HTMLElement & {
  requestFullscreen?: (options?: {
    navigationUI?: "auto" | "hide" | "show";
    screen?: ManagedScreen;
  }) => Promise<void>;
};

type ManagedScreen = Screen & {
  readonly availLeft: number;
  readonly availTop: number;
  readonly isPrimary: boolean;
  readonly label?: string;
};

type ScreenDetails = {
  readonly screens: readonly ManagedScreen[];
  readonly currentScreen: ManagedScreen;
};

type DisplayOption = {
  id: string;
  label: string;
  screen: ManagedScreen;
};

type MultiScreenWindow = Window & {
  getScreenDetails?: () => Promise<ScreenDetails>;
};

export function useFullscreen() {
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [fullscreenError, setFullscreenError] = useState<string | null>(null);
  const [displayOptions, setDisplayOptions] = useState<DisplayOption[]>([]);
  const [selectedScreenId, setSelectedScreenId] = useState("");

  // Stay in sync with browser state (Esc key, OS gestures, etc.)
  useEffect(() => {
    const onChange = () => setIsFullscreen(!!document.fullscreenElement);
    document.addEventListener("fullscreenchange", onChange);
    return () => document.removeEventListener("fullscreenchange", onChange);
  }, []);

  const enterFullscreen = useCallback(async () => {
    const el = document.documentElement as FullscreenElement;
    if (!el.requestFullscreen) return;
    setFullscreenError(null);
    try {
      // "hide" strips the URL bar / title bar / window buttons.
      await el.requestFullscreen({ navigationUI: "hide" });
      setIsFullscreen(true);
    } catch (error) {
      setFullscreenError(
        error instanceof Error
          ? error.message
          : "The browser could not enter fullscreen mode.",
      );
    }
  }, []);

  const enterFullscreenOnSecondScreen = useCallback(async () => {
    const multiScreenWindow = window as MultiScreenWindow;
    if (!multiScreenWindow.getScreenDetails) {
      setFullscreenError(
        "This browser does not support selecting a second display.",
      );
      return;
    }

    const el = document.documentElement as FullscreenElement;
    if (!el.requestFullscreen) {
      setFullscreenError("This browser does not support fullscreen mode.");
      return;
    }

    setFullscreenError(null);
    try {
      if (displayOptions.length > 1) {
        const selectedDisplay = displayOptions.find(
          (option) => option.id === selectedScreenId,
        );
        if (!selectedDisplay) return;

        await el.requestFullscreen({
          navigationUI: "hide",
          screen: selectedDisplay.screen,
        });
        setIsFullscreen(true);
        return;
      }

      const screenDetails = await multiScreenWindow.getScreenDetails();
      const otherScreens = screenDetails.screens.filter(
        (screen) =>
          screen !== screenDetails.currentScreen &&
          (screen.availLeft !== screenDetails.currentScreen.availLeft ||
            screen.availTop !== screenDetails.currentScreen.availTop ||
            screen.width !== screenDetails.currentScreen.width ||
            screen.height !== screenDetails.currentScreen.height),
      );

      if (otherScreens.length === 0) {
        setFullscreenError("Connect a second display to use this feature.");
        return;
      }

      if (otherScreens.length > 1) {
        const options = otherScreens.map((screen, index) => {
          const displayName =
            screen.label?.trim() ||
            `Display ${index + 1} (${screen.width} × ${screen.height})`;
          return {
            id: String(index),
            label: screen.isPrimary ? `${displayName} (Primary)` : displayName,
            screen,
          };
        });
        setDisplayOptions(options);
        setSelectedScreenId("");
        return;
      }

      setDisplayOptions([]);
      await el.requestFullscreen({
        navigationUI: "hide",
        screen: otherScreens[0],
      });
      setIsFullscreen(true);
    } catch (error) {
      setFullscreenError(
        error instanceof Error
          ? error.message
          : "The browser could not open fullscreen on the second display.",
      );
    }
  }, [displayOptions, selectedScreenId]);

  const selectFullscreenDisplay = useCallback(
    async (screenId: string) => {
      const selectedDisplay = displayOptions.find(
        (option) => option.id === screenId,
      );
      if (!selectedDisplay) return;

      const el = document.documentElement as FullscreenElement;
      if (!el.requestFullscreen) {
        setFullscreenError("This browser does not support fullscreen mode.");
        return;
      }

      setSelectedScreenId(screenId);
      setFullscreenError(null);
      try {
        await el.requestFullscreen({
          navigationUI: "hide",
          screen: selectedDisplay.screen,
        });
        setIsFullscreen(true);
      } catch (error) {
        setFullscreenError(
          error instanceof Error
            ? error.message
            : "The browser could not open fullscreen on the selected display.",
        );
      }
    },
    [displayOptions],
  );

  const exitFullscreen = useCallback(async () => {
    try {
      if (document.fullscreenElement) {
        await document.exitFullscreen();
      }
    } catch {
      /* ignore */
    }
    setIsFullscreen(false);
  }, []);

  const toggleFullscreen = useCallback(() => {
    if (document.fullscreenElement) void exitFullscreen();
    else void enterFullscreen();
  }, [enterFullscreen, exitFullscreen]);

  return {
    isFullscreen,
    fullscreenError,
    displayOptions,
    selectedScreenId,
    selectFullscreenDisplay,
    enterFullscreen,
    enterFullscreenOnSecondScreen,
    exitFullscreen,
    toggleFullscreen,
  };
}
