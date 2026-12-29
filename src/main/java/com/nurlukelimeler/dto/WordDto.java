package com.nurlukelimeler.dto;

import com.nurlukelimeler.model.Word;

public record WordDto(
        Long id,
        String ottoman,
        String ottomanScript,
        String turkish,
        String emoji,
        Long packId,
        String packName
) {
    public static WordDto from(Word w) {
        return new WordDto(
                w.getId(),
                w.getOttoman(),
                w.getOttomanScript(),
                w.getTurkish(),
                w.getEmoji(),
                w.getPack().getId(),
                w.getPack().getName()
        );
    }
}
