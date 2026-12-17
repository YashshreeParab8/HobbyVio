package com.hobbyvio.hobbyviobackend.repository;

import com.hobbyvio.hobbyviobackend.entity.Category;
import org.springframework.data.jpa.repository.JpaRepository;

public interface CategoryRepository extends JpaRepository<Category, Integer> {
}