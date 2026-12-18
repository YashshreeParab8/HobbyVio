package com.hobbyvio.hobbyviobackend.controller;

import com.hobbyvio.hobbyviobackend.entity.ReviewFeedback;
import com.hobbyvio.hobbyviobackend.repository.ReviewFeedbackRepository;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/api/reviews")
@CrossOrigin(origins = "*")
public class ReviewFeedbackController {

    @Autowired
    private ReviewFeedbackRepository reviewFeedbackRepository;

    @GetMapping
    public List<ReviewFeedback> getAllReviews() {
        return reviewFeedbackRepository.findAll();
    }

    @GetMapping("/{id}")
    public ResponseEntity<ReviewFeedback> getReviewById(@PathVariable Integer id) {
        return reviewFeedbackRepository.findById(id)
                .map(ResponseEntity::ok)
                .orElse(ResponseEntity.notFound().build());
    }

    @PostMapping
    public ReviewFeedback createReview(@RequestBody ReviewFeedback review) {
        return reviewFeedbackRepository.save(review);
    }
}