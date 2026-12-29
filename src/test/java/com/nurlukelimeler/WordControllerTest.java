package com.nurlukelimeler;

import com.nurlukelimeler.config.AdminAuthInterceptor;
import com.nurlukelimeler.config.CacheConfig;
import com.nurlukelimeler.model.WordPack;
import com.nurlukelimeler.repository.WordPackRepository;
import com.nurlukelimeler.repository.WordRepository;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.cache.CacheManager;
import org.springframework.http.MediaType;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.web.servlet.MockMvc;

import static org.hamcrest.Matchers.*;
import static org.junit.jupiter.api.Assertions.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest
@AutoConfigureMockMvc
@TestPropertySource(properties = {
        "spring.datasource.url=jdbc:h2:mem:nurlutestdb;DB_CLOSE_DELAY=-1",
        "app.admin.password=testpass"
})
class WordControllerTest {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private WordPackRepository wordPackRepository;

    @Autowired
    private WordRepository wordRepository;

    @Autowired
    private CacheManager cacheManager;

    @Test
    void publicEndpointsReturnInitialPacksAndWords() throws Exception {
        mockMvc.perform(get("/api/packs"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$", hasSize(greaterThanOrEqualTo(3))))
                .andExpect(jsonPath("$[0].wordCount", is(10)));

        Long firstPackId = wordPackRepository.findAllByOrderByDisplayOrderAscIdAsc().get(0).getId();

        mockMvc.perform(get("/api/packs/" + firstPackId + "/words"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$", hasSize(10)))
                .andExpect(jsonPath("$[0].ottoman", not(emptyOrNullString())))
                .andExpect(jsonPath("$[0].ottomanScript", not(emptyOrNullString())));

        mockMvc.perform(get("/api/words/review").param("limit", "10"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$", hasSize(10)));
    }

    @Test
    void adminEndpointRejectsWithoutValidPassword() throws Exception {
        mockMvc.perform(post("/api/admin/packs")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"name\":\"Yeni Paket\"}"))
                .andExpect(status().isUnauthorized());

        mockMvc.perform(post("/api/admin/packs")
                        .header(AdminAuthInterceptor.ADMIN_HEADER, "yanlis")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"name\":\"Yeni Paket\"}"))
                .andExpect(status().isUnauthorized());
    }

    @Test
    void adminCanCreatePackBulkAddWordsAndEvictCaches() throws Exception {
        // Populate caches
        mockMvc.perform(get("/api/packs")).andExpect(status().isOk());
        assertNotNull(cacheManager.getCache(CacheConfig.PACKS).get("all"));

        mockMvc.perform(post("/api/admin/packs")
                        .header(AdminAuthInterceptor.ADMIN_HEADER, "testpass")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"name\":\"Deneme Paketi\",\"emoji\":\"✨\",\"displayOrder\":99}"))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.name", is("Deneme Paketi")));

        // Cache should be evicted on write
        assertNull(cacheManager.getCache(CacheConfig.PACKS).get("all"));

        WordPack created = wordPackRepository.findAllByOrderByDisplayOrderAscIdAsc().stream()
                .filter(p -> "Deneme Paketi".equals(p.getName()))
                .findFirst()
                .orElseThrow();

        mockMvc.perform(post("/api/admin/words/bulk")
                        .header(AdminAuthInterceptor.ADMIN_HEADER, "testpass")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"packId\":" + created.getId() + ",\"text\":\"Hüsn = Güzellik = حسن = 🌸\\nSükûn = Sessizlik = سكون = 🌙\"}"))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.addedCount", is(2)))
                .andExpect(jsonPath("$.words[0].ottoman", is("Hüsn")))
                .andExpect(jsonPath("$.words[0].ottomanScript", is("حسن")))
                .andExpect(jsonPath("$.words[0].turkish", is("Güzellik")));

        mockMvc.perform(delete("/api/admin/packs/" + created.getId())
                        .header(AdminAuthInterceptor.ADMIN_HEADER, "testpass"))
                .andExpect(status().isNoContent());

        assertEquals(0, wordRepository.countByPackId(created.getId()));
    }
}
