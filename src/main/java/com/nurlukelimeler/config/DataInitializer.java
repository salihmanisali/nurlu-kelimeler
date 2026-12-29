package com.nurlukelimeler.config;

import com.nurlukelimeler.model.Word;
import com.nurlukelimeler.model.WordPack;
import com.nurlukelimeler.repository.WordPackRepository;
import com.nurlukelimeler.repository.WordRepository;
import org.springframework.boot.CommandLineRunner;
import org.springframework.stereotype.Component;

import java.util.List;

@Component
public class DataInitializer implements CommandLineRunner {

    private final WordPackRepository wordPackRepository;
    private final WordRepository wordRepository;

    public DataInitializer(WordPackRepository wordPackRepository, WordRepository wordRepository) {
        this.wordPackRepository = wordPackRepository;
        this.wordRepository = wordRepository;
    }

    @Override
    public void run(String... args) {
        if (wordPackRepository.count() > 0) {
            return;
        }

        WordPack ahlak = wordPackRepository.save(new WordPack("Güzel Ahlak", "🌙", 1));
        WordPack ilim = wordPackRepository.save(new WordPack("İlim ve Hikmet", "📚", 2));
        WordPack hayat = wordPackRepository.save(new WordPack("Günlük Hayat ve Huzur", "🕌", 3));

        List<Word> initialWords = List.of(
                // 1. Paket: Güzel Ahlak (10 kelime)
                new Word("Sabır", "صبر", "Dayanmak, beklemek", "🌱", ahlak),
                new Word("Şükür", "شكر", "Teşekkür etmek", "🤲", ahlak),
                new Word("Merhamet", "مرحمت", "Acımak, şefkat göstermek", "💛", ahlak),
                new Word("Edep", "ادب", "Güzel terbiye, nezaket", "🌸", ahlak),
                new Word("Haya", "حيا", "Utanma duygusu", "🌷", ahlak),
                new Word("İhsan", "احسان", "İyilik etmek", "🎁", ahlak),
                new Word("Vefa", "وفا", "Sözünde durmak, dostluğu unutmamak", "🤝", ahlak),
                new Word("Tevazu", "تواضع", "Alçakgönüllülük", "🕊️", ahlak),
                new Word("Cömert", "جومرد", "Paylaşmayı seven", "🧺", ahlak),
                new Word("Sadakat", "صداقت", "Doğruluk, bağlılık", "⭐", ahlak),

                // 2. Paket: İlim ve Hikmet (10 kelime)
                new Word("Nur", "نور", "Işık, aydınlık", "✨", ilim),
                new Word("İlim", "علم", "Bilgi", "📖", ilim),
                new Word("Hikmet", "حكمت", "Derin bilgelik", "💡", ilim),
                new Word("Kalem", "قلم", "Yazı aracı", "✍️", ilim),
                new Word("Tefekkür", "تفكر", "Derin düşünmek", "🌌", ilim),
                new Word("Gayret", "غيرت", "Çok çalışmak, çaba", "💪", ilim),
                new Word("Azim", "عزم", "Kararlılık", "🏔️", ilim),
                new Word("Fikir", "فكر", "Düşünce", "💭", ilim),
                new Word("Hakikat", "حقيقت", "Gerçek", "💎", ilim),
                new Word("Muallim", "معلم", "Öğretmen", "👩‍🏫", ilim),

                // 3. Paket: Günlük Hayat ve Huzur (10 kelime)
                new Word("Selam", "سلام", "Esenlik ve barış dileği", "👋", hayat),
                new Word("Bereket", "بركت", "Bolluk, hayırlı artış", "🌾", hayat),
                new Word("Şifa", "شفا", "İyileşmek, sağlık", "🌿", hayat),
                new Word("Huzur", "حضور", "Gönül rahatlığı", "☁️", hayat),
                new Word("Dua", "دعا", "Allah'a yalvarmak, istemek", "🤲", hayat),
                new Word("Niyet", "نيت", "Gönülden karar vermek", "🎯", hayat),
                new Word("Emanet", "امانت", "Korunması için bırakılan şey", "🔑", hayat),
                new Word("Misafir", "مسافر", "Konuk", "🏠", hayat),
                new Word("Muhabbet", "محبت", "Sevgi, içten sohbet", "❤️", hayat),
                new Word("Kısmet", "قسمت", "Nasip, pay", "🌟", hayat)
        );

        wordRepository.saveAll(initialWords);
    }
}
