package com.nurlukelimeler.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

public record WordRequest(
        @NotBlank(message = "Osmanlıca kelime boş olamaz")
        @Size(max = 120, message = "Osmanlıca kelime en fazla 120 karakter olabilir")
        String ottoman,

        @Size(max = 120, message = "Osmanlıca yazılış en fazla 120 karakter olabilir")
        String ottomanScript,

        @NotBlank(message = "Türkçe karşılık boş olamaz")
        @Size(max = 160, message = "Türkçe karşılık en fazla 160 karakter olabilir")
        String turkish,

        @Size(max = 16, message = "Emoji en fazla 16 karakter olabilir")
        String emoji,

        @NotNull(message = "Paket seçilmelidir")
        Long packId
) {
}
