import { Download, FileArchive } from "lucide-react";

import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { FieldLegend, FieldSet } from "@/components/ui/field";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Spinner } from "@/components/ui/spinner";
import { FULL } from "@/lib/frame-plan";

const DOWNLOAD_WIDTHS = [
  { value: "1080", label: "1080 px wide" },
  { value: "2048", label: "2048 px wide" },
  { value: "4096", label: "4096 px wide" },
  { value: FULL, label: "Full (the cropped Photo's own pixels)" },
];

interface OutputSectionProps {
  /** A value from DOWNLOAD_WIDTHS, as the Select gives it. */
  downloadWidth: string;
  onDownloadWidthChange: (downloadWidth: string) => void;
  /** Set when the canvas limit made the last download smaller than the chosen size. */
  sizeNotice: string | null;
  photoCount: number;
  /** False until the Preview is ready. */
  canDownload: boolean;
  /** The Photo the Batch ZIP renders now, or null when no ZIP is on its way. */
  zipProgress: { current: number; total: number } | null;
  onDownload: () => void;
  onZipDownload: () => void;
  onCancelZip: () => void;
}

export function OutputSection({
  downloadWidth,
  onDownloadWidthChange,
  sizeNotice,
  photoCount,
  canDownload,
  zipProgress,
  onDownload,
  onZipDownload,
  onCancelZip,
}: OutputSectionProps) {
  return (
    <FieldSet>
      <FieldLegend>Output</FieldLegend>
      <Select
        items={DOWNLOAD_WIDTHS}
        value={downloadWidth}
        onValueChange={(size) => {
          if (size) onDownloadWidthChange(size);
        }}
      >
        <SelectTrigger className="w-full" aria-label="Download Width">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {DOWNLOAD_WIDTHS.map((s) => (
            <SelectItem key={s.value} value={s.value}>
              {s.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      <p className="text-sm text-muted-foreground">JPEG, no EXIF data.</p>
      {sizeNotice && (
        <Alert>
          <AlertDescription role="status">{sizeNotice}</AlertDescription>
        </Alert>
      )}
      <Button onClick={onDownload} className="w-full" disabled={!canDownload || zipProgress !== null}>
        <Download aria-hidden /> {photoCount > 1 ? "Download this photo" : "Download"}
      </Button>
      {photoCount > 1 &&
        (zipProgress ? (
          <div className="flex items-center gap-2">
            <Spinner className="size-4 text-muted-foreground" aria-hidden />
            <p role="status" className="flex-1 text-sm">
              Rendering {zipProgress.current} of {zipProgress.total}
            </p>
            <Button variant="outline" size="sm" onClick={onCancelZip}>
              Cancel
            </Button>
          </div>
        ) : (
          <Button variant="outline" onClick={onZipDownload} className="w-full" disabled={!canDownload}>
            <FileArchive aria-hidden /> Download all {photoCount} as ZIP
          </Button>
        ))}
    </FieldSet>
  );
}
