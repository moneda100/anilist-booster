#![allow(dead_code)]
//! Cálculos de tiempo de visionado / lectura y planificación de maratones.
//! Se usan desde la interfaz (misma lógica replicada en TypeScript) y se prueban aquí.

pub fn remaining_items(total: Option<i64>, progress: i64) -> Option<i64> {
    let total = total?;
    if total <= 0 {
        return None;
    }
    Some((total - progress.max(0)).max(0))
}

/// Minutos restantes para terminar un anime o manga.
/// duration_minutes: duración del episodio (24 por defecto si falta).
/// minutes_per_chapter: minutos por capítulo de manga (5 por defecto).
pub fn remaining_minutes(
    total: Option<i64>,
    progress: i64,
    duration_minutes: Option<i64>,
    is_manga: bool,
    minutes_per_chapter: i64,
) -> Option<i64> {
    let remaining = remaining_items(total, progress)?;
    let per_item = if is_manga {
        minutes_per_chapter.max(1)
    } else {
        duration_minutes.unwrap_or(24).max(1)
    };
    Some(remaining * per_item)
}

/// Fecha (timestamp en segundos) en la que se terminaría viendo X minutos al día.
pub fn estimate_finish_ts(now_ts: i64, remaining_minutes: i64, daily_minutes: i64) -> Option<i64> {
    if remaining_minutes <= 0 || daily_minutes <= 0 {
        return None;
    }
    // El primer tramo se consume hoy; solo se suman días completos adicionales.
    let mut days = (remaining_minutes + daily_minutes - 1) / daily_minutes - 1;
    if days < 0 {
        days = 0;
    }
    Some(now_ts + days * 86_400)
}

/// Texto legible en español: "2 d 3 h", "5 h 20 min", "45 min".
pub fn format_duration_es(minutes: i64) -> String {
    let minutes = minutes.max(0);
    let days = minutes / 1440;
    let hours = (minutes % 1440) / 60;
    let mins = minutes % 60;
    if days > 0 {
        if hours > 0 {
            format!("{days} d {hours} h")
        } else {
            format!("{days} d")
        }
    } else if hours > 0 {
        if mins > 0 {
            format!("{hours} h {mins} min")
        } else {
            format!("{hours} h")
        }
    } else {
        format!("{mins} min")
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn tiempo_restante_anime() {
        // 24 episodios, 5 vistos, 24 min c/u => 19 * 24 = 456 min
        assert_eq!(remaining_minutes(Some(24), 5, Some(24), false, 5), Some(456));
        // Sin duración => estimación de 24 min
        assert_eq!(remaining_minutes(Some(12), 0, None, false, 5), Some(288));
        // Ya completado
        assert_eq!(remaining_minutes(Some(12), 15, Some(24), false, 5), Some(0));
        // Sin total conocido
        assert_eq!(remaining_minutes(None, 3, Some(24), false, 5), None);
    }

    #[test]
    fn tiempo_restante_manga() {
        // 100 capítulos, 20 leídos, 5 min por capítulo
        assert_eq!(remaining_minutes(Some(100), 20, None, true, 5), Some(400));
    }

    #[test]
    fn fecha_fin_maraton() {
        let now = 1_700_000_000;
        // 300 min restantes a 120 min/día => hoy, mañana y pasado (2 días)
        assert_eq!(estimate_finish_ts(now, 300, 120), Some(now + 2 * 86_400));
        // 240 min a 120 min/día => hoy y mañana (1 día)
        assert_eq!(estimate_finish_ts(now, 240, 120), Some(now + 86_400));
        // Menos de un día completo => hoy
        assert_eq!(estimate_finish_ts(now, 1, 120), Some(now));
        assert_eq!(estimate_finish_ts(now, 120, 120), Some(now));
        assert_eq!(estimate_finish_ts(now, 121, 120), Some(now + 86_400));
        assert_eq!(estimate_finish_ts(now, 0, 120), None);
        assert_eq!(estimate_finish_ts(now, 100, 0), None);
    }

    #[test]
    fn formato_duracion() {
        assert_eq!(format_duration_es(45), "45 min");
        assert_eq!(format_duration_es(320), "5 h 20 min");
        assert_eq!(format_duration_es(1440), "1 d");
        assert_eq!(format_duration_es(2760), "1 d 22 h");
    }
}
