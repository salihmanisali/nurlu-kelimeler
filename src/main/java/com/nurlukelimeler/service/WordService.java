package com.nurlukelimeler.service;

import com.nurlukelimeler.config.CacheConfig;
import com.nurlukelimeler.dto.BulkWordRequest;
import com.nurlukelimeler.dto.PackRequest;
import com.nurlukelimeler.dto.PackSummary;
import com.nurlukelimeler.dto.WordDto;
import com.nurlukelimeler.dto.WordRequest;
import com.nurlukelimeler.model.Word;
import com.nurlukelimeler.model.WordPack;
import com.nurlukelimeler.repository.WordPackRepository;
import com.nurlukelimeler.repository.WordRepository;
import org.springframework.cache.Cache;
import org.springframework.cache.CacheManager;
import org.springframework.cache.annotation.CacheEvict;
import org.springframework.cache.annotation.Cacheable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.*;

@Service
public class WordService {

    private final WordPackRepository wordPackRepository;
    private final WordRepository wordRepository;
    private final CacheManager cacheManager;

    public WordService(WordPackRepository wordPackRepository,
                       WordRepository wordRepository,
                       CacheManager cacheManager) {
        this.wordPackRepository = wordPackRepository;
        this.wordRepository = wordRepository;
        this.cacheManager = cacheManager;
    }

    @Cacheable(value = CacheConfig.PACKS, key = "'all'")
    public List<PackSummary> getAllPacks() {
        List<WordPack> packs = wordPackRepository.findAllByOrderByDisplayOrderAscIdAsc();
        Map<Long, Long> counts = new HashMap<>();
        for (Object[] row : wordRepository.findWordCountsByPack()) {
            counts.put(((Number) row[0]).longValue(), ((Number) row[1]).longValue());
        }
        List<PackSummary> result = new ArrayList<>();
        for (WordPack p : packs) {
            result.add(new PackSummary(
                    p.getId(),
                    p.getName(),
                    p.getEmoji(),
                    p.getDisplayOrder(),
                    counts.getOrDefault(p.getId(), 0L)
            ));
        }
        return result;
    }

    @Cacheable(value = CacheConfig.WORDS_BY_PACK, key = "#packId")
    public List<WordDto> getWordsByPack(Long packId) {
        if (!wordPackRepository.existsById(packId)) {
            throw new NoSuchElementException("Paket bulunamadı: " + packId);
        }
        return wordRepository.findByPackIdOrderByIdAsc(packId)
                .stream()
                .map(WordDto::from)
                .toList();
    }

    public List<WordDto> getReviewWords(int limit) {
        int safeLimit = Math.max(1, Math.min(limit, 50));
        List<Word> pool = new ArrayList<>(wordRepository.findAllByOrderByIdAsc());
        Collections.shuffle(pool);
        if (pool.size() > safeLimit) {
            pool = pool.subList(0, safeLimit);
        }
        return pool.stream().map(WordDto::from).toList();
    }

    public List<WordDto> getAllWordsForAdmin(Long packId) {
        List<Word> words = packId != null
                ? wordRepository.findByPackIdOrderByIdAsc(packId)
                : wordRepository.findAllByOrderByPackDisplayOrderAscPackIdAscIdAsc();
        return words.stream().map(WordDto::from).toList();
    }

    public WordPack getPackOrThrow(Long packId) {
        return wordPackRepository.findById(packId)
                .orElseThrow(() -> new NoSuchElementException("Paket bulunamadı: " + packId));
    }

    // --- Pack Admin Operations ---

    @Transactional
    @CacheEvict(value = {CacheConfig.PACKS, CacheConfig.WORDS_BY_PACK, CacheConfig.REVIEW_POOL}, allEntries = true)
    public PackSummary createPack(PackRequest request) {
        String name = request.name().trim();
        if (wordPackRepository.existsByNameIgnoreCase(name)) {
            throw new IllegalArgumentException("Bu isimde bir paket zaten var: " + name);
        }
        int order = request.displayOrder() != null
                ? request.displayOrder()
                : (int) wordPackRepository.count() + 1;
        WordPack saved = wordPackRepository.save(new WordPack(name, normalizeOptional(request.emoji()), order));
        return new PackSummary(saved.getId(), saved.getName(), saved.getEmoji(), saved.getDisplayOrder(), 0L);
    }

    @Transactional
    @CacheEvict(value = {CacheConfig.PACKS, CacheConfig.WORDS_BY_PACK, CacheConfig.REVIEW_POOL}, allEntries = true)
    public PackSummary updatePack(Long id, PackRequest request) {
        WordPack pack = getPackOrThrow(id);
        pack.setName(request.name().trim());
        pack.setEmoji(normalizeOptional(request.emoji()));
        if (request.displayOrder() != null) {
            pack.setDisplayOrder(request.displayOrder());
        }
        WordPack saved = wordPackRepository.save(pack);
        long count = wordRepository.countByPackId(saved.getId());
        return new PackSummary(saved.getId(), saved.getName(), saved.getEmoji(), saved.getDisplayOrder(), count);
    }

    @Transactional
    @CacheEvict(value = {CacheConfig.PACKS, CacheConfig.WORDS_BY_PACK, CacheConfig.REVIEW_POOL}, allEntries = true)
    public void deletePack(Long id) {
        if (!wordPackRepository.existsById(id)) {
            throw new NoSuchElementException("Paket bulunamadı: " + id);
        }
        wordRepository.deleteByPackId(id);
        wordPackRepository.deleteById(id);
    }

    // --- Word Admin Operations ---

    @Transactional
    @CacheEvict(value = {CacheConfig.PACKS, CacheConfig.WORDS_BY_PACK, CacheConfig.REVIEW_POOL}, allEntries = true)
    public WordDto createWord(WordRequest request) {
        WordPack pack = getPackOrThrow(request.packId());
        Word word = new Word(
                request.ottoman().trim(),
                normalizeOptional(request.ottomanScript()),
                request.turkish().trim(),
                normalizeOptional(request.emoji()),
                pack
        );
        return WordDto.from(wordRepository.save(word));
    }

    @Transactional
    @CacheEvict(value = {CacheConfig.PACKS, CacheConfig.WORDS_BY_PACK, CacheConfig.REVIEW_POOL}, allEntries = true)
    public List<WordDto> createBulkWords(BulkWordRequest request) {
        WordPack pack = getPackOrThrow(request.packId());
        String[] lines = request.text().split("\\r?\\n");
        List<Word> toSave = new ArrayList<>();

        for (String rawLine : lines) {
            String line = rawLine.trim();
            if (line.isEmpty()) {
                continue;
            }
            List<String> parts = splitParts(line);
            if (parts.size() < 2) {
                continue;
            }
            String ottoman = parts.get(0).trim();
            String turkish = parts.get(1).trim();
            String ottomanScript = parts.size() >= 3 ? normalizeOptional(parts.get(2)) : null;
            String emoji = parts.size() >= 4 ? normalizeOptional(parts.get(3)) : null;

            if (ottoman.isEmpty() || turkish.isEmpty()) {
                continue;
            }
            toSave.add(new Word(ottoman, ottomanScript, turkish, emoji, pack));
        }

        if (toSave.isEmpty()) {
            throw new IllegalArgumentException(
                    "Geçerli kelime bulunamadı. Her satırı 'Nur = Işık = نور = ✨' biçiminde yazın."
            );
        }

        return wordRepository.saveAll(toSave).stream().map(WordDto::from).toList();
    }

    @Transactional
    @CacheEvict(value = {CacheConfig.PACKS, CacheConfig.WORDS_BY_PACK, CacheConfig.REVIEW_POOL}, allEntries = true)
    public WordDto updateWord(Long id, WordRequest request) {
        Word word = wordRepository.findById(id)
                .orElseThrow(() -> new NoSuchElementException("Kelime bulunamadı: " + id));
        WordPack pack = getPackOrThrow(request.packId());
        word.setOttoman(request.ottoman().trim());
        word.setOttomanScript(normalizeOptional(request.ottomanScript()));
        word.setTurkish(request.turkish().trim());
        word.setEmoji(normalizeOptional(request.emoji()));
        word.setPack(pack);
        return WordDto.from(wordRepository.save(word));
    }

    @Transactional
    @CacheEvict(value = {CacheConfig.PACKS, CacheConfig.WORDS_BY_PACK, CacheConfig.REVIEW_POOL}, allEntries = true)
    public void deleteWord(Long id) {
        if (!wordRepository.existsById(id)) {
            throw new NoSuchElementException("Kelime bulunamadı: " + id);
        }
        wordRepository.deleteById(id);
    }

    public List<String> evictAllCaches() {
        List<String> cleared = new ArrayList<>();
        for (String name : cacheManager.getCacheNames()) {
            Cache cache = cacheManager.getCache(name);
            if (cache != null) {
                cache.clear();
                cleared.add(name);
            }
        }
        return cleared;
    }

    private String normalizeOptional(String value) {
        if (value == null || value.trim().isEmpty()) {
            return null;
        }
        return value.trim();
    }

    private List<String> splitParts(String line) {
        String[] separators = {"=", " - ", ";", "\t", "|"};
        for (String sep : separators) {
            if (line.contains(sep)) {
                List<String> result = new ArrayList<>();
                int start = 0;
                int idx;
                while ((idx = line.indexOf(sep, start)) >= 0) {
                    result.add(line.substring(start, idx));
                    start = idx + sep.length();
                }
                result.add(line.substring(start));
                return result;
            }
        }
        return List.of();
    }
}
