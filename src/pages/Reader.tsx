import { useEffect, useState, useRef } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { useAuth } from "@/lib/auth";
import { dbClient } from "@/lib/db-config";
import { Button } from "@/components/ui/button";
import { Slider } from "@/components/ui/slider";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import {
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  Settings,
  Highlighter,
  StickyNote,
  BookOpen,
  Lightbulb,
  BookMarked,
} from "lucide-react";
import { toast } from "sonner";
import ePub, { Book as EpubBook, Rendition } from "epubjs";
import { ReaderSettings } from "@/components/reader/ReaderSettings";
import { HighlightsList } from "@/components/reader/HighlightsList";
import { NotesList } from "@/components/reader/NotesList";

type ViewMode = "single" | "double";
type Theme = "light" | "dark" | "sepia";

const Reader = () => {
  const { bookId } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const viewerRef = useRef<HTMLDivElement>(null);
  const [book, setBook] = useState<EpubBook | null>(null);
  const [rendition, setRendition] = useState<Rendition | null>(null);
  const [bookData, setBookData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [loadingMessage, setLoadingMessage] = useState("Loading your book...");
  const [currentLocation, setCurrentLocation] = useState<string>("");
  const [progress, setProgress] = useState(0);
  
  // Load user settings from localStorage
  const loadUserSettings = () => {
    try {
      const savedSettings = localStorage.getItem('user_reader_settings');
      if (savedSettings) {
        const settings = JSON.parse(savedSettings);
        return settings;
      }
    } catch (error) {
      console.error("Error loading user settings:", error);
    }
    return {
      viewMode: "single" as ViewMode,
      theme: "light" as Theme,
      fontSize: 18,
      readerWidth: 70,
      ambientLight: true,
    };
  };

  const userSettings = loadUserSettings();
  
  const [viewMode, setViewMode] = useState<ViewMode>(userSettings.viewMode);
  const [theme, setTheme] = useState<Theme>(userSettings.theme);
  const [fontSize, setFontSize] = useState(userSettings.fontSize);
  const [readerWidth, setReaderWidth] = useState(userSettings.readerWidth);
  const [ambientLight, setAmbientLight] = useState(userSettings.ambientLight);
  
  const [showSettings, setShowSettings] = useState(false);
  const [showHighlights, setShowHighlights] = useState(false);
  const [showNotes, setShowNotes] = useState(false);
  
  // Selection popup state
  const [selectionPopup, setSelectionPopup] = useState<{
    show: boolean;
    x: number;
    y: number;
    text: string;
    cfiRange: string;
    showColorPicker: boolean;
  }>({
    show: false,
    x: 0,
    y: 0,
    text: "",
    cfiRange: "",
    showColorPicker: false,
  });

  // Note dialog state
  const [noteDialog, setNoteDialog] = useState({
    open: false,
    text: "",
    note: "",
    cfiRange: "",
  });

  useEffect(() => {
    if (!bookId) {
      navigate("/library");
      return;
    }
    loadBook();
  }, [bookId, navigate]);

  // Separate effect to render the book once both book and viewerRef are ready
  useEffect(() => {
    if (book && viewerRef.current && !rendition && bookData) {
      renderBook();
    }
  }, [book, viewMode, bookData]);

  const renderBook = async () => {
    if (!book || !viewerRef.current) return;

    try {
      console.log("🔧 Creating rendition with viewMode:", viewMode);
      const rend = book.renderTo(viewerRef.current, {
        width: "100%",
        height: "100%",
        spread: viewMode === "double" ? "always" : "none",
      });

      console.log("✅ Rendition created");
      setRendition(rend);
      
      console.log(" Book data:", bookData);
      console.log("📍 Saved location (current_page):", bookData?.current_page);
      
      // Display book IMMEDIATELY at saved location or from beginning
      if (bookData?.current_page) {
        console.log("✅ Resuming from saved page:", bookData.current_page);
        setLoadingMessage("Resuming from last page...");
        await rend.display(bookData.current_page);
        
        // Add a small delay to ensure content is fully rendered before hiding loader
        setTimeout(() => {
          setLoading(false);
        }, 300);
      } else {
        console.log("📖 Starting from beginning (no saved location)");
        await rend.display();
        setLoading(false);
      }
      
      console.log("✅ Book displayed! Now generating locations in background...");

      // Generate locations IN BACKGROUND (non-blocking) for progress calculation
      book.locations.generate(1600).then(() => {
        console.log("✅ Locations generated:", book.locations.length(), "locations");
        // Update progress now that locations are ready
        const currentLocation = rend.currentLocation();
        if (currentLocation && book.locations?.percentageFromCfi) {
          const cfi = (currentLocation as any).start?.cfi || (currentLocation as any).start;
          const percent = book.locations.percentageFromCfi(cfi);
          const progressPercent = Math.round(percent * 100);
          console.log("📊 Initial Progress:", progressPercent + "%");
          setProgress(progressPercent);
          setCurrentLocation(cfi);
        }
      });

      // Track page changes and update progress
      rend.on("relocated", (location: any) => {
        const cfi = location?.start?.cfi || location.start;
        console.log("📄 Page relocated to CFI:", cfi);
        setCurrentLocation(cfi);
        
        // Calculate progress percentage (only if locations are ready)
        if (book.locations?.percentageFromCfi) {
          const percent = book.locations.percentageFromCfi(cfi);
          const progressPercent = Math.round(percent * 100);
          console.log("📊 Progress:", progressPercent + "%");
          setProgress(progressPercent);
        }
      });

      // Handle text selection
      rend.on("selected", (cfiRange: string, contents: any) => {
        const selection = contents.window.getSelection();
        if (!selection || selection.rangeCount === 0) return;
        
        const selectedText = selection.toString().trim();
        if (!selectedText) return;

        const range = selection.getRangeAt(0);
        const rect = range.getBoundingClientRect();
        
        // Get the iframe position to calculate absolute coordinates
        const iframe = viewerRef.current?.querySelector('iframe');
        const iframeRect = iframe?.getBoundingClientRect();
        
        if (iframeRect) {
          setSelectionPopup({
            show: true,
            x: iframeRect.left + rect.left + rect.width / 2,
            y: iframeRect.top + rect.top - 10,
            text: selectedText,
            cfiRange: cfiRange,
            showColorPicker: false,
          });
        }
      });

      applyTheme(rend, theme);
      rend.themes.fontSize(`${fontSize}px`);
      console.log("Theme and font size applied");
      
      // Load and display saved highlights
      loadHighlights(rend);
    } catch (error) {
      console.error("Error rendering book:", error);
    }
  };

  const loadHighlights = (rend: Rendition) => {
    try {
      const highlights = JSON.parse(localStorage.getItem(`highlights_${bookId}`) || "[]");
      console.log("Loading highlights:", highlights);
      
      highlights.forEach((highlight: any) => {
        rend.annotations.add(
          "highlight",
          highlight.cfiRange,
          {},
          undefined,
          "hl",
          { 
            fill: highlight.color || "#ffeb3b", 
            "fill-opacity": "0.3", 
            "mix-blend-mode": "multiply" 
          }
        );
      });
      
      console.log(`Loaded ${highlights.length} highlights`);
    } catch (error) {
      console.error("Error loading highlights:", error);
    }
  };

  const loadBook = async () => {
    try {
      // Require authentication to read books
      if (!user) {
        toast.error("Please sign in to read books");
        navigate("/auth");
        return;
      }
      
      const userId = user.id;
      console.log("Loading book for user:", userId, "bookId:", bookId);
      
      setLoadingMessage("Loading book metadata...");
      const { data, error } = await dbClient
        .from("books")
        .select("*")
        .eq("id", bookId)
        .single();

      console.log("Book query result:", { data, error });

      if (error) {
        console.error("Error loading book metadata:", error);
        throw error;
      }
      
      if (!data) {
        throw new Error("Book not found");
      }
      
      setBookData(data);
      console.log("Book metadata loaded:", data);

      // Try to download the file from IndexedDB
      console.log("Loading book file from:", data.file_path);
      setLoadingMessage("Opening your book...");
      const { data: downloadData, error: downloadError } = await dbClient.storage
        .from("books")
        .download(data.file_path);
      
      console.log("Download result:", { downloadData, downloadError });
      
      if (downloadError || !downloadData) {
        console.error("Download error:", downloadError);
        throw new Error("Failed to load book file from storage");
      }
      
      const fileData = downloadData;
      console.log("Book file loaded, size:", fileData.size, "bytes");

      if (!fileData) throw new Error("File not found");

      const arrayBuffer = await fileData.arrayBuffer();
      console.log("Converting to ArrayBuffer, size:", arrayBuffer.byteLength);
      const epubBook = ePub(arrayBuffer);
      console.log("EPUB instance created, waiting for ready...");
      await epubBook.ready;
      console.log("EPUB book ready");
      setBook(epubBook);

      await dbClient
        .from("books")
        .update({ last_opened: new Date().toISOString() })
        .eq("id", bookId);
    } catch (error) {
      console.error("Error loading book:", error);
      toast.error("Failed to load book");
      navigate("/library");
    } finally {
      setLoading(false);
    }
  };

  const applyTheme = (rend: Rendition, selectedTheme: Theme) => {
    if (selectedTheme === "light") {
      rend.themes.override("background", "hsl(0 0% 100%)");
      rend.themes.override("color", "hsl(0 0% 13%)");
      rend.themes.override("padding", "40px");
    } else if (selectedTheme === "dark") {
      rend.themes.override("background", "hsl(220 13% 13%)");
      rend.themes.override("color", "hsl(0 0% 90%)");
      rend.themes.override("padding", "40px");
    } else if (selectedTheme === "sepia") {
      // Book Mode: vintage book texture with parchment color
      const bookBg = "#f4f1e8";
      rend.themes.override("background", bookBg);
      rend.themes.override("color", "hsl(30 25% 20%)");
      rend.themes.override("padding", "40px");
      
      // Add realistic vintage book texture using multiple layers
      rend.themes.override("background-image", `
        radial-gradient(ellipse at top left, rgba(139, 119, 101, 0.05) 0%, transparent 50%),
        radial-gradient(ellipse at top right, rgba(139, 119, 101, 0.05) 0%, transparent 50%),
        radial-gradient(ellipse at bottom left, rgba(101, 84, 64, 0.03) 0%, transparent 50%),
        linear-gradient(180deg, rgba(139, 119, 101, 0.02) 0%, transparent 40%, rgba(101, 84, 64, 0.02) 100%),
        repeating-linear-gradient(
          0deg,
          transparent 0px,
          rgba(139, 119, 101, 0.015) 1px,
          transparent 2px,
          transparent 4px
        ),
        repeating-linear-gradient(
          90deg,
          transparent 0px,
          rgba(139, 119, 101, 0.01) 1px,
          transparent 2px,
          transparent 3px
        )
      `);
      
      // Add subtle paper grain noise
      rend.themes.override("box-shadow", "inset 0 0 100px rgba(139, 119, 101, 0.05)");
    }
  };

  const nextPage = () => {
    if (rendition) {
      rendition.next();
    }
  };

  const prevPage = () => {
    if (rendition) {
      rendition.prev();
    }
  };

  // Navigate to a specific progress percentage
  const navigateToProgress = (progressPercent: number) => {
    if (!rendition || !book.locations) return;
    
    try {
      const percentage = progressPercent / 100;
      const cfi = book.locations.cfiFromPercentage(percentage);
      console.log("🎯 Navigating to", progressPercent + "%", "CFI:", cfi);
      rendition.display(cfi);
    } catch (error) {
      console.error("Error navigating to progress:", error);
    }
  };

  // Save reading progress to database
  const saveReadingProgress = async (cfi: string, progressPercent: number) => {
    if (!bookId || !cfi) return;

    try {
      console.log("💾 Saving reading progress:", { 
        bookId, 
        cfi, 
        progress: progressPercent 
      });
      
      await dbClient
        .from("books")
        .update({
          current_page: cfi,
          progress: progressPercent,
          last_opened: new Date().toISOString(),
        })
        .eq("id", bookId);
      
      console.log("✅ Reading progress saved successfully!");
    } catch (error) {
      console.error("❌ Error saving reading progress:", error);
    }
  };

  // Auto-save reading progress when location changes
  useEffect(() => {
    if (currentLocation && progress >= 0) {
      // Debounce the save operation
      const timeoutId = setTimeout(() => {
        saveReadingProgress(currentLocation, progress);
      }, 2000); // Save 2 seconds after user stops navigating

      return () => clearTimeout(timeoutId);
    }
  }, [currentLocation, progress]);

  const saveUserSettings = (settings: {
    viewMode: ViewMode;
    theme: Theme;
    fontSize: number;
    readerWidth: number;
    ambientLight: boolean;
  }) => {
    try {
      localStorage.setItem('user_reader_settings', JSON.stringify(settings));
    } catch (error) {
      console.error("Error saving user settings:", error);
    }
  };

  const handleFontSizeChange = (value: number[]) => {
    const newSize = value[0];
    setFontSize(newSize);
    saveUserSettings({ viewMode, theme, fontSize: newSize, readerWidth, ambientLight });
    if (rendition) {
      rendition.themes.fontSize(`${newSize}px`);
    }
  };

  const handleReaderWidthChange = (value: number[]) => {
    const newWidth = value[0];
    setReaderWidth(newWidth);
    saveUserSettings({ viewMode, theme, fontSize, readerWidth: newWidth, ambientLight });
  };

  const handleAmbientLightChange = (enabled: boolean) => {
    setAmbientLight(enabled);
    saveUserSettings({ viewMode, theme, fontSize, readerWidth, ambientLight: enabled });
  };

  const handleHighlight = (color: string = "#ffeb3b") => {
    if (!selectionPopup.cfiRange || !rendition) return;

    try {
      // Add highlight to the rendition
      rendition.annotations.add(
        "highlight",
        selectionPopup.cfiRange,
        {},
        undefined,
        "hl",
        { fill: color, "fill-opacity": "0.3", "mix-blend-mode": "multiply" }
      );

      // Save highlight to localStorage
      const highlights = JSON.parse(localStorage.getItem(`highlights_${bookId}`) || "[]");
      highlights.push({
        id: Date.now().toString(),
        cfiRange: selectionPopup.cfiRange,
        text: selectionPopup.text,
        color: color,
        createdAt: new Date().toISOString(),
      });
      localStorage.setItem(`highlights_${bookId}`, JSON.stringify(highlights));

      toast.success("Highlight added");
      setSelectionPopup({ show: false, x: 0, y: 0, text: "", cfiRange: "", showColorPicker: false });
    } catch (error) {
      console.error("Error adding highlight:", error);
      toast.error("Failed to add highlight");
    }
  };

  const handleAddNote = () => {
    setNoteDialog({
      open: true,
      text: selectionPopup.text,
      note: "",
      cfiRange: selectionPopup.cfiRange,
    });
    setSelectionPopup({ show: false, x: 0, y: 0, text: "", cfiRange: "", showColorPicker: false });
  };

  const handleSaveNote = () => {
    if (!noteDialog.note.trim()) {
      toast.error("Please enter a note");
      return;
    }

    try {
      const notes = JSON.parse(localStorage.getItem(`notes_${bookId}`) || "[]");
      notes.push({
        id: Date.now().toString(),
        cfiRange: noteDialog.cfiRange,
        text: noteDialog.text,
        note: noteDialog.note,
        createdAt: new Date().toISOString(),
      });
      localStorage.setItem(`notes_${bookId}`, JSON.stringify(notes));

      toast.success("Note saved");
      setNoteDialog({ open: false, text: "", note: "", cfiRange: "" });
    } catch (error) {
      console.error("Error saving note:", error);
      toast.error("Failed to save note");
    }
  };

  const handleDictionary = async () => {
    const word = selectionPopup.text.toLowerCase().trim();
    
    try {
      const response = await fetch(`https://api.dictionaryapi.dev/api/v2/entries/en/${word}`);
      if (response.ok) {
        const data = await response.json();
        const definition = data[0]?.meanings[0]?.definitions[0]?.definition || "No definition found";
        toast.info(`${word}: ${definition}`, { duration: 5000 });
      } else {
        toast.error("Definition not found");
      }
    } catch (error) {
      console.error("Dictionary error:", error);
      toast.error("Failed to fetch definition");
    }
    
    setSelectionPopup({ show: false, x: 0, y: 0, text: "", cfiRange: "", showColorPicker: false });
  };

  const closeSelectionPopup = () => {
    setSelectionPopup({ show: false, x: 0, y: 0, text: "", cfiRange: "", showColorPicker: false });
  };

  const handleThemeChange = (newTheme: Theme) => {
    setTheme(newTheme);
    saveUserSettings({ viewMode, theme: newTheme, fontSize, readerWidth, ambientLight });
    if (rendition) {
      applyTheme(rendition, newTheme);
    }
  };

  const handleViewModeChange = (mode: ViewMode) => {
    setViewMode(mode);
    saveUserSettings({ viewMode: mode, theme, fontSize, readerWidth, ambientLight });
    if (book && viewerRef.current && rendition) {
      const location = rendition.currentLocation();
      const currentCfi = (location as any)?.start?.cfi || (location as any)?.start || "";
      rendition.destroy();
      
      const newRend = book.renderTo(viewerRef.current, {
        width: "100%",
        height: "100%",
        spread: mode === "double" ? "always" : "none",
      });

      setRendition(newRend);
      
      if (currentCfi) {
        newRend.display(currentCfi);
      } else {
        newRend.display();
      }

      applyTheme(newRend, theme);
      newRend.themes.fontSize(`${fontSize}px`);

      newRend.on("relocated", (location: any) => {
        const cfi = location?.start?.cfi || location.start;
        setCurrentLocation(cfi);
        if (book.locations?.percentageFromCfi) {
          const percent = book.locations.percentageFromCfi(cfi);
          setProgress(Math.round(percent * 100));
        }
      });
    }
  };

  useEffect(() => {
    if (currentLocation && bookId && progress >= 0) {
      const saveProgress = async () => {
        await dbClient
          .from("books")
          .update({
            progress: Number(progress),
          })
          .eq("id", bookId);
      };
      
      const debounce = setTimeout(saveProgress, 1000);
      return () => clearTimeout(debounce);
    }
  }, [currentLocation, progress, bookId]);

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background">
        <div className="flex flex-col items-center gap-4">
          <div className="relative">
            <div className="animate-spin rounded-full h-16 w-16 border-b-4 border-primary"></div>
            <BookOpen className="h-8 w-8 text-primary absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2" />
          </div>
          <div className="text-center">
            <p className="text-lg font-medium text-foreground">{loadingMessage}</p>
            <p className="text-sm text-muted-foreground mt-1">This will only take a moment</p>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div 
      className="min-h-screen flex flex-col transition-colors duration-300"
      style={{
        backgroundColor: ambientLight ? 'hsl(var(--background))' : 'hsl(220 13% 13%)'
      }}
    >
      <header className="border-b bg-card/50 backdrop-blur-sm px-4 py-3 flex items-center justify-between">
        <div className="flex items-center gap-4">
          <Button
            variant="ghost"
            size="sm"
            onClick={() => navigate("/library")}
          >
            <ArrowLeft className="h-4 w-4 mr-2" />
            Library
          </Button>
          <div className="flex items-center gap-2">
            <BookOpen className="h-5 w-5 text-primary" />
            <h1 className="font-semibold text-lg line-clamp-1">
              {bookData?.title}
            </h1>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <Button
            variant="ghost"
            size="sm"
            onClick={() => {
              setShowHighlights(!showHighlights);
              setShowNotes(false);
              setShowSettings(false);
            }}
          >
            <Highlighter className="h-4 w-4" />
          </Button>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => {
              setShowNotes(!showNotes);
              setShowHighlights(false);
              setShowSettings(false);
            }}
          >
            <StickyNote className="h-4 w-4" />
          </Button>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => {
              setShowSettings(!showSettings);
              setShowHighlights(false);
              setShowNotes(false);
            }}
          >
            <Settings className="h-4 w-4" />
          </Button>
        </div>
      </header>

      <div className="flex-1 flex relative">
        <div className="flex-1 flex items-center justify-center p-4">
          <Button
            variant="ghost"
            className="absolute left-4 top-1/2 -translate-y-1/2 z-10 h-32 w-16 hover:bg-primary/10 rounded-xl"
            onClick={prevPage}
          >
            <ChevronLeft className="h-10 w-10" />
          </Button>

          <div
            ref={viewerRef}
            className="rounded-lg shadow-2xl overflow-hidden transition-all duration-300"
            style={{
              width: `${readerWidth}%`,
              maxWidth: '1200px',
              height: '100%',
              background:
                theme === "sepia"
                  ? "hsl(38 44% 88%)"
                  : theme === "dark"
                  ? "hsl(220 13% 13%)"
                  : "hsl(0 0% 100%)",
            }}
          />

          <Button
            variant="ghost"
            className="absolute right-4 top-1/2 -translate-y-1/2 z-10 h-32 w-16 hover:bg-primary/10 rounded-xl"
            onClick={nextPage}
          >
            <ChevronRight className="h-10 w-10" />
          </Button>
        </div>

        {showSettings && (
          <ReaderSettings
            viewMode={viewMode}
            theme={theme}
            fontSize={fontSize}
            readerWidth={readerWidth}
            ambientLight={ambientLight}
            onViewModeChange={handleViewModeChange}
            onThemeChange={handleThemeChange}
            onFontSizeChange={handleFontSizeChange}
            onReaderWidthChange={handleReaderWidthChange}
            onAmbientLightChange={handleAmbientLightChange}
          />
        )}

        {showHighlights && bookId && (
          <HighlightsList bookId={bookId} />
        )}

        {showNotes && bookId && (
          <NotesList bookId={bookId} />
        )}
      </div>

      {/* Text Selection Popup */}
      {selectionPopup.show && (
        <>
          {/* Backdrop to close popup */}
          <div
            className="fixed inset-0 z-30"
            onClick={closeSelectionPopup}
          />
          
          {/* Popup Menu */}
          <div
            className="fixed z-40 bg-popover text-popover-foreground rounded-lg shadow-lg border flex flex-col"
            style={{
              left: `${selectionPopup.x}px`,
              top: `${selectionPopup.y}px`,
              transform: 'translate(-50%, -100%)',
            }}
          >
            {!selectionPopup.showColorPicker ? (
              <div className="p-1 flex gap-1">
                <Button
                  variant="ghost"
                  size="sm"
                  className="gap-2"
                  onClick={() => setSelectionPopup(prev => ({ ...prev, showColorPicker: true }))}
                >
                  <Highlighter className="h-4 w-4 text-yellow-500" />
                  Highlight
                </Button>
                
                <Button
                  variant="ghost"
                  size="sm"
                  className="gap-2"
                  onClick={handleAddNote}
                >
                  <StickyNote className="h-4 w-4 text-blue-500" />
                  Note
                </Button>
                
                {/* Show dictionary only for single words */}
                {selectionPopup.text.trim().split(/\s+/).length === 1 && (
                  <Button
                    variant="ghost"
                    size="sm"
                    className="gap-2"
                    onClick={handleDictionary}
                  >
                    <BookMarked className="h-4 w-4 text-purple-500" />
                    Dictionary
                  </Button>
                )}
              </div>
            ) : (
              <div className="p-2">
                <div className="text-xs text-muted-foreground mb-2">Choose color:</div>
                <div className="flex gap-2">
                  <button
                    className="w-8 h-8 rounded-full border-2 border-gray-300"
                    style={{ backgroundColor: "#ffeb3b" }}
                    onClick={() => handleHighlight("#ffeb3b")}
                    title="Yellow"
                  />
                  <button
                    className="w-8 h-8 rounded-full border-2 border-gray-300"
                    style={{ backgroundColor: "#4caf50" }}
                    onClick={() => handleHighlight("#4caf50")}
                    title="Green"
                  />
                  <button
                    className="w-8 h-8 rounded-full border-2 border-gray-300"
                    style={{ backgroundColor: "#2196f3" }}
                    onClick={() => handleHighlight("#2196f3")}
                    title="Blue"
                  />
                  <button
                    className="w-8 h-8 rounded-full border-2 border-gray-300"
                    style={{ backgroundColor: "#ff9800" }}
                    onClick={() => handleHighlight("#ff9800")}
                    title="Orange"
                  />
                  <button
                    className="w-8 h-8 rounded-full border-2 border-gray-300"
                    style={{ backgroundColor: "#e91e63" }}
                    onClick={() => handleHighlight("#e91e63")}
                    title="Pink"
                  />
                </div>
              </div>
            )}
          </div>
        </>
      )}

      {/* Note Dialog */}
      <Dialog open={noteDialog.open} onOpenChange={(open) => setNoteDialog(prev => ({ ...prev, open }))}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Add Note</DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <div>
              <label className="text-sm font-medium text-muted-foreground">Selected Text:</label>
              <p className="text-sm mt-1 p-3 bg-secondary rounded-md italic">
                "{noteDialog.text}"
              </p>
            </div>
            <div>
              <label className="text-sm font-medium">Your Note:</label>
              <Textarea
                value={noteDialog.note}
                onChange={(e) => setNoteDialog(prev => ({ ...prev, note: e.target.value }))}
                placeholder="Write your note here..."
                className="mt-1 min-h-[120px]"
                autoFocus
              />
            </div>
          </div>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setNoteDialog({ open: false, text: "", note: "", cfiRange: "" })}
            >
              Cancel
            </Button>
            <Button onClick={handleSaveNote}>
              Save Note
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <footer className="border-t bg-card/50 backdrop-blur-sm px-4 py-3">
        <div className="flex items-center gap-4">
          <span className="text-sm text-muted-foreground whitespace-nowrap">
            {progress}%
          </span>
          <Slider
            value={[progress]}
            max={100}
            step={1}
            className="flex-1"
            onValueChange={(value) => navigateToProgress(value[0])}
          />
        </div>
      </footer>
    </div>
  );
};

export default Reader;
