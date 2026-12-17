package com.hobbyvio.hobbyviobackend.repository;

import com.hobbyvio.hobbyviobackend.entity.ReviewFeedback;
import org.springframework.data.jpa.repository.JpaRepository;

public interface ReviewFeedbackRepository extends JpaRepository<ReviewFeedback, Integer> {
}