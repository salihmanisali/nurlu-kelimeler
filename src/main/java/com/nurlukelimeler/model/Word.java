package com.nurlukelimeler.model;

import jakarta.persistence.*;
import java.time.LocalDateTime;

@Entity
@Table(name = "words", indexes = {
        @Index(name = "idx_words_pack_id", columnList = "pack_id")
})
public class Word {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false, length = 120)
    private String ottoman;

    @Column(length = 120)
    private String ottomanScript;

    @Column(nullable = false, length = 160)
    private String turkish;

    @Column(length = 16)
    private String emoji;

    @ManyToOne(fetch = FetchType.EAGER, optional = false)
    @JoinColumn(name = "pack_id", nullable = false)
    private WordPack pack;

    @Column(nullable = false, updatable = false)
    private LocalDateTime createdAt;

    public Word() {
    }

    public Word(String ottoman, String ottomanScript, String turkish, String emoji, WordPack pack) {
        this.ottoman = ottoman;
        this.ottomanScript = ottomanScript;
        this.turkish = turkish;
        this.emoji = emoji;
        this.pack = pack;
    }

    @PrePersist
    protected void onCreate() {
        if (this.createdAt == null) {
            this.createdAt = LocalDateTime.now();
        }
    }

    public Long getId() {
        return id;
    }

    public void setId(Long id) {
        this.id = id;
    }

    public String getOttoman() {
        return ottoman;
    }

    public void setOttoman(String ottoman) {
        this.ottoman = ottoman;
    }

    public String getOttomanScript() {
        return ottomanScript;
    }

    public void setOttomanScript(String ottomanScript) {
        this.ottomanScript = ottomanScript;
    }

    public String getTurkish() {
        return turkish;
    }

    public void setTurkish(String turkish) {
        this.turkish = turkish;
    }

    public String getEmoji() {
        return emoji;
    }

    public void setEmoji(String emoji) {
        this.emoji = emoji;
    }

    public WordPack getPack() {
        return pack;
    }

    public void setPack(WordPack pack) {
        this.pack = pack;
    }

    public LocalDateTime getCreatedAt() {
        return createdAt;
    }

    public void setCreatedAt(LocalDateTime createdAt) {
        this.createdAt = createdAt;
    }
}
