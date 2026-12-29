package com.nurlukelimeler.repository;

import com.nurlukelimeler.model.WordPack;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface WordPackRepository extends JpaRepository<WordPack, Long> {

    List<WordPack> findAllByOrderByDisplayOrderAscIdAsc();

    boolean existsByNameIgnoreCase(String name);
}
