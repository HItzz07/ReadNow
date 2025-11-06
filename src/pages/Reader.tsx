import { useEffect, useState, useRef } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { useAuth } from "@/lib/auth";
import { dbClient } from "@/lib/db-config";
import { Button } from "@/components/ui/button";
import { Slider } from "@/components/ui/slider";
import {
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  Settings,
  Highlighter,
  StickyNote,
  BookOpen,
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
  const [currentLocation, setCurrentLocation] = useState<string>("");
  const [progress, setProgress] = useState(0);
  
  const [viewMode, setViewMode] = useState<ViewMode>("single");
  const [theme, setTheme] = useState<Theme>("light");
  const [fontSize, setFontSize] = useState(18);
  const [readerWidth, setReaderWidth] = useState(70); // Width in percentage
  const [showSettings, setShowSettings] = useState(false);
  const [showHighlights, setShowHighlights] = useState(false);
  const [showNotes, setShowNotes] = useState(false);

  useEffect(() => {
    if (!bookId) {
      navigate("/library");
      return;
    }
    loadBook();
  }, [bookId, navigate]);

  // Separate effect to render the book once both book and viewerRef are ready
  useEffect(() => {
    if (book && viewerRef.current && !rendition) {
      renderBook();
    }
  }, [book, viewMode]);

  const renderBook = async () => {
    if (!book || !viewerRef.current) return;

    try {
      console.log("Creating rendition with viewMode:", viewMode);
      const rend = book.renderTo(viewerRef.current, {
        width: "100%",
        height: "100%",
        spread: viewMode === "double" ? "always" : "none",
      });

      console.log("Rendition created:", rend);
      setRendition(rend);
      
      if ((bookData as any)?.current_page) {
        console.log("Displaying saved page:", (bookData as any).current_page);
        await rend.display((bookData as any).current_page);
      } else {
        console.log("Displaying from beginning");
        await rend.display();
      }
      
      console.log("Book content displayed");

      rend.on("relocated", (location: any) => {
        const cfi = location?.start?.cfi || location.start;
        console.log("Page relocated to:", cfi);
        setCurrentLocation(cfi);
        if (book.locations?.percentageFromCfi) {
          const percent = book.locations.percentageFromCfi(cfi);
          setProgress(Math.round(percent * 100));
        }
      });

      applyTheme(rend, theme);
      rend.themes.fontSize(`${fontSize}px`);
      console.log("Theme and font size applied");
    } catch (error) {
      console.error("Error rendering book:", error);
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
    } else if (selectedTheme === "dark") {
      rend.themes.override("background", "hsl(220 13% 13%)");
      rend.themes.override("color", "hsl(0 0% 90%)");
    } else if (selectedTheme === "sepia") {
      // Book Mode: vintage book texture with parchment color
      rend.themes.override("background", "hsl(38 44% 88%)");
      rend.themes.override("color", "hsl(30 25% 20%)");
      
      // Add subtle paper texture using CSS
      rend.themes.override("background-image", `
        repeating-linear-gradient(
          0deg,
          rgba(139, 119, 101, 0.03) 0px,
          transparent 1px,
          transparent 2px,
          rgba(139, 119, 101, 0.03) 3px
        ),
        repeating-linear-gradient(
          90deg,
          rgba(139, 119, 101, 0.03) 0px,
          transparent 1px,
          transparent 2px,
          rgba(139, 119, 101, 0.03) 3px
        )
      `);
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

  const handleFontSizeChange = (value: number[]) => {
    const newSize = value[0];
    setFontSize(newSize);
    if (rendition) {
      rendition.themes.fontSize(`${newSize}px`);
    }
  };

  const handleReaderWidthChange = (value: number[]) => {
    setReaderWidth(value[0]);
  };

  const handleThemeChange = (newTheme: Theme) => {
    setTheme(newTheme);
    if (rendition) {
      applyTheme(rendition, newTheme);
    }
  };

  const handleViewModeChange = (mode: ViewMode) => {
    setViewMode(mode);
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
      <div className="min-h-screen flex items-center justify-center">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary"></div>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex flex-col bg-background">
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
            size="icon"
            className="absolute left-4 top-1/2 -translate-y-1/2 z-10"
            onClick={prevPage}
          >
            <ChevronLeft className="h-6 w-6" />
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
            size="icon"
            className="absolute right-4 top-1/2 -translate-y-1/2 z-10"
            onClick={nextPage}
          >
            <ChevronRight className="h-6 w-6" />
          </Button>
        </div>

        {showSettings && (
          <ReaderSettings
            viewMode={viewMode}
            theme={theme}
            fontSize={fontSize}
            readerWidth={readerWidth}
            onViewModeChange={handleViewModeChange}
            onThemeChange={handleThemeChange}
            onFontSizeChange={handleFontSizeChange}
            onReaderWidthChange={handleReaderWidthChange}
          />
        )}

        {showHighlights && bookId && (
          <HighlightsList bookId={bookId} />
        )}

        {showNotes && bookId && (
          <NotesList bookId={bookId} />
        )}
      </div>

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
            disabled
          />
        </div>
      </footer>
    </div>
  );
};

export default Reader;
