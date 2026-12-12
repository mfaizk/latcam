import * as piexif from 'piexifjs';

export interface ExifInput {
  latitude: number | null;
  longitude: number | null;
  altitude: number | null;
  accuracy: number | null;
  heading: number | null;
  date: Date;
  evidenceId: string;
  capturedBy: string;
  description: string;
}

const pad = (n: number) => String(n).padStart(2, '0');
/** EXIF ASCII fields can't hold non-Latin text; the full text lives in the ledger. */
const ascii = (s: string) => s.normalize('NFKD').replace(/[^\x20-\x7E]/g, '').trim();
const rational = (v: number, denom = 100): [number, number] => [Math.round(Math.abs(v) * denom), denom];

/** Writes GPS, time and evidence metadata into the JPEG's EXIF block. */
export const addExifMetadata = (base64Image: string, m: ExifInput): string => {
  try {
    const isDataUrl = base64Image.startsWith('data:');
    const imageString = isDataUrl ? base64Image : `data:image/jpeg;base64,${base64Image}`;

    let exif: any;
    try {
      exif = piexif.load(imageString);
    } catch {
      exif = {};
    }
    exif['0th'] = exif['0th'] ?? {};
    exif.Exif = exif.Exif ?? {};
    exif.GPS = {};

    const d = m.date;
    const local = `${d.getFullYear()}:${pad(d.getMonth() + 1)}:${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;

    exif['0th'][piexif.ImageIFD.Software] = 'LatCam';
    exif['0th'][piexif.ImageIFD.DateTime] = local;
    exif['0th'][piexif.ImageIFD.ImageDescription] = ascii(m.description);
    if (ascii(m.capturedBy)) exif['0th'][piexif.ImageIFD.Artist] = ascii(m.capturedBy);

    exif.Exif[piexif.ExifIFD.DateTimeOriginal] = local;
    exif.Exif[piexif.ExifIFD.DateTimeDigitized] = local;
    exif.Exif[piexif.ExifIFD.ImageUniqueID] = m.evidenceId;

    if (m.latitude !== null && m.longitude !== null) {
      exif.GPS[piexif.GPSIFD.GPSVersionID] = [2, 3, 0, 0];
      exif.GPS[piexif.GPSIFD.GPSLatitude] = piexif.GPSHelper.degToDmsRational(Math.abs(m.latitude));
      exif.GPS[piexif.GPSIFD.GPSLatitudeRef] = m.latitude >= 0 ? 'N' : 'S';
      exif.GPS[piexif.GPSIFD.GPSLongitude] = piexif.GPSHelper.degToDmsRational(Math.abs(m.longitude));
      exif.GPS[piexif.GPSIFD.GPSLongitudeRef] = m.longitude >= 0 ? 'E' : 'W';

      // GPS time is always UTC
      exif.GPS[piexif.GPSIFD.GPSDateStamp] = `${d.getUTCFullYear()}:${pad(d.getUTCMonth() + 1)}:${pad(d.getUTCDate())}`;
      exif.GPS[piexif.GPSIFD.GPSTimeStamp] = [[d.getUTCHours(), 1], [d.getUTCMinutes(), 1], [d.getUTCSeconds(), 1]];

      if (m.altitude !== null) {
        exif.GPS[piexif.GPSIFD.GPSAltitude] = rational(m.altitude);
        exif.GPS[piexif.GPSIFD.GPSAltitudeRef] = m.altitude >= 0 ? 0 : 1;
      }
      if (m.accuracy !== null) exif.GPS[piexif.GPSIFD.GPSHPositioningError] = rational(m.accuracy);
      if (m.heading !== null) {
        exif.GPS[piexif.GPSIFD.GPSImgDirection] = rational(m.heading);
        exif.GPS[piexif.GPSIFD.GPSImgDirectionRef] = 'T';
      }
    }

    // Thumbnails from the source can carry an un-stamped preview — drop them
    delete exif.thumbnail;
    delete exif['1st'];

    const updated = piexif.insert(piexif.dump(exif), imageString);
    return isDataUrl ? updated : updated.replace(/^data:image\/jpeg;base64,/, '');
  } catch (err) {
    console.error('Error setting EXIF metadata:', err);
    return base64Image;
  }
};
