import type { QueryExecutor } from "../db/pool";

export interface UserPreferencesRecord {
  userId: string;
  preferredTheme: "light" | "dark";
  largerReadingText: boolean;
  autoPlayVoice: boolean;
  updatedAt: Date;
}

export interface UserRepository {
  getPreferences(userId: string): Promise<UserPreferencesRecord | null>;
}

/**
 * Optional authenticated user preference boundary.
 * Guest usage never creates rows in users or user_preferences.
 */
export class PostgresUserRepository implements UserRepository {
  constructor(private readonly db: QueryExecutor) {}

  async getPreferences(userId: string): Promise<UserPreferencesRecord | null> {
    const result = await this.db.query<{
      user_id: string;
      preferred_theme: "light" | "dark";
      larger_reading_text: boolean;
      auto_play_voice: boolean;
      updated_at: Date;
    }>(
      `
        SELECT user_id, preferred_theme, larger_reading_text, auto_play_voice, updated_at
        FROM user_preferences
        WHERE user_id = $1
      `,
      [userId],
    );

    const row = result.rows[0];
    if (!row) {
      return null;
    }

    return {
      userId: row.user_id,
      preferredTheme: row.preferred_theme,
      largerReadingText: row.larger_reading_text,
      autoPlayVoice: row.auto_play_voice,
      updatedAt: row.updated_at,
    };
  }
}
