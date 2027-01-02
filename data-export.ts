import { File, Paths } from "expo-file-system";
import {
  backupDatabaseAsync,
  openDatabaseAsync,
  type SQLiteDatabase,
} from "expo-sqlite";
import * as Sharing from "expo-sharing";
export async function shareCsv(name: string, content: string) {
  if (!(await Sharing.isAvailableAsync())) throw Error("Ulashish mavjud emas");
  const file = new File(Paths.cache, name);
  file.create({ overwrite: true });
  file.write(content);
  await Sharing.shareAsync(file.uri, {
    mimeType: "text/csv",
    dialogTitle: "BIRKASSA hisoboti",
  });
}
export async function shareBackup(db: SQLiteDatabase) {
  if (!(await Sharing.isAvailableAsync())) throw Error("Ulashish mavjud emas");
  const name = "BIRKASSA-" + Date.now() + ".sqlite";
  const target = await openDatabaseAsync(
    name,
    { useNewConnection: true },
    Paths.cache.uri,
  );
  try {
    await backupDatabaseAsync({ sourceDatabase: db, destDatabase: target });
    await target.execAsync("PRAGMA journal_mode=DELETE;");
    const result = await target.getFirstAsync<{ quick_check: string }>(
      "PRAGMA quick_check",
    );
    if (result?.quick_check !== "ok")
      throw Error("Zaxira nusxasi yaxlitligi tekshiruvdan o‘tmadi");
  } finally {
    await target.closeAsync();
  }
  const file = new File(Paths.cache, name);
  await Sharing.shareAsync(file.uri, {
    mimeType: "application/octet-stream",
    dialogTitle: "BIRKASSA zaxira nusxasi",
  });
}
