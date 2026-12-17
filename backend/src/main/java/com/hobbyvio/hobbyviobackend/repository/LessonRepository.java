package com.hobbyvio.hobbyviobackend.repository;

import com.hobbyvio.hobbyviobackend.entity.Lesson;
import org.springframework.data.jpa.repository.JpaRepository;

public interface LessonRepository extends JpaRepository<Lesson, Integer> {
}