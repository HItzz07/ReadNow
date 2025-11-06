import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Slider } from "@/components/ui/slider";
import { Switch } from "@/components/ui/switch";
import { Columns2, FileText, Sun, Moon, BookOpen, Lightbulb } from "lucide-react";

interface ReaderSettingsProps {
  viewMode: "single" | "double";
  theme: "light" | "dark" | "sepia";
  fontSize: number;
  readerWidth: number;
  ambientLight: boolean;
  onViewModeChange: (mode: "single" | "double") => void;
  onThemeChange: (theme: "light" | "dark" | "sepia") => void;
  onFontSizeChange: (value: number[]) => void;
  onReaderWidthChange: (value: number[]) => void;
  onAmbientLightChange: (enabled: boolean) => void;
}

export const ReaderSettings = ({
  viewMode,
  theme,
  fontSize,
  readerWidth,
  ambientLight,
  onViewModeChange,
  onThemeChange,
  onFontSizeChange,
  onReaderWidthChange,
  onAmbientLightChange,
}: ReaderSettingsProps) => {
  return (
    <Card className="w-80 absolute right-4 top-20 z-20 shadow-xl">
      <CardHeader>
        <CardTitle className="text-lg">Reader Settings</CardTitle>
      </CardHeader>
      <CardContent className="space-y-6">
        <div className="space-y-3">
          <Label>View Mode</Label>
          <RadioGroup
            value={viewMode}
            onValueChange={(value) => onViewModeChange(value as "single" | "double")}
          >
            <div className="flex items-center space-x-2">
              <RadioGroupItem value="single" id="single" />
              <Label htmlFor="single" className="flex items-center gap-2 cursor-pointer">
                <FileText className="h-4 w-4" />
                Single Page
              </Label>
            </div>
            <div className="flex items-center space-x-2">
              <RadioGroupItem value="double" id="double" />
              <Label htmlFor="double" className="flex items-center gap-2 cursor-pointer">
                <Columns2 className="h-4 w-4" />
                Double Page
              </Label>
            </div>
          </RadioGroup>
        </div>

        <div className="space-y-3">
          <Label>Theme</Label>
          <RadioGroup
            value={theme}
            onValueChange={(value) => onThemeChange(value as "light" | "dark" | "sepia")}
          >
            <div className="flex items-center space-x-2">
              <RadioGroupItem value="light" id="light" />
              <Label htmlFor="light" className="flex items-center gap-2 cursor-pointer">
                <Sun className="h-4 w-4" />
                Light
              </Label>
            </div>
            <div className="flex items-center space-x-2">
              <RadioGroupItem value="dark" id="dark" />
              <Label htmlFor="dark" className="flex items-center gap-2 cursor-pointer">
                <Moon className="h-4 w-4" />
                Dark
              </Label>
            </div>
            <div className="flex items-center space-x-2">
              <RadioGroupItem value="sepia" id="sepia" />
              <Label htmlFor="sepia" className="flex items-center gap-2 cursor-pointer">
                <BookOpen className="h-4 w-4" />
                Book Mode
              </Label>
            </div>
          </RadioGroup>
        </div>

        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <Label>Font Size</Label>
            <span className="text-sm text-muted-foreground">{fontSize}px</span>
          </div>
          <Slider
            value={[fontSize]}
            min={12}
            max={32}
            step={1}
            onValueChange={onFontSizeChange}
          />
        </div>

        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <Label>Reader Width</Label>
            <span className="text-sm text-muted-foreground">{readerWidth}%</span>
          </div>
          <Slider
            value={[readerWidth]}
            min={40}
            max={100}
            step={5}
            onValueChange={onReaderWidthChange}
          />
        </div>

        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <Label htmlFor="ambient-light" className="flex items-center gap-2">
              <Lightbulb className="h-4 w-4" />
              Ambient Light
            </Label>
            <Switch
              id="ambient-light"
              checked={ambientLight}
              onCheckedChange={onAmbientLightChange}
            />
          </div>
          <p className="text-xs text-muted-foreground">
            Dims the page background without affecting reader content
          </p>
        </div>
      </CardContent>
    </Card>
  );
};
