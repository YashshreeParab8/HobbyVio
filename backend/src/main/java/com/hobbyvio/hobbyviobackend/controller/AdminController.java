package com.hobbyvio.hobbyviobackend.controller;

import com.hobbyvio.hobbyviobackend.entity.*;
import com.hobbyvio.hobbyviobackend.repository.*;
import org.springframework.web.bind.annotation.*;

import java.util.HashMap;
import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/admin")
@CrossOrigin(origins = "*")
public class AdminController {

    private final UserRepository userRepo;
    private final CategoryRepository categoryRepo;
    private final HobbyRepository hobbyRepo;
    private final LessonRepository lessonRepo;
    private final WorkshopStoreRepository workshopStoreRepo;
    private final ReviewFeedbackRepository reviewRepo;

    public AdminController(
            UserRepository userRepo,
            CategoryRepository categoryRepo,
            HobbyRepository hobbyRepo,
            LessonRepository lessonRepo,
            WorkshopStoreRepository workshopStoreRepo,
            ReviewFeedbackRepository reviewRepo) {
        this.userRepo = userRepo;
        this.categoryRepo = categoryRepo;
        this.hobbyRepo = hobbyRepo;
        this.lessonRepo = lessonRepo;
        this.workshopStoreRepo = workshopStoreRepo;
        this.reviewRepo = reviewRepo;
    }

    // 1. Top 4 KPI Cards
    @GetMapping("/stats")
    public Map<String, Long> getDashboardStats() {
        Map<String, Long> stats = new HashMap<>();
        stats.put("registeredLearners", userRepo.count());
        stats.put("hobbyCategories", categoryRepo.count());
        stats.put("workshopsAndStores", workshopStoreRepo.count());
        stats.put("surveysAndReviews", reviewRepo.count());
        return stats;
    }

    // 2. Tab 1: Users
    @GetMapping("/users")
    public List<User> getAllUsers() {
        return userRepo.findAll();
    }

    @PostMapping("/users")
    public User addUser(@RequestBody User user) {
        if (user.getPasswordHash() == null || user.getPasswordHash().isEmpty()) {
            user.setPasswordHash("$2a$10$defaultpasswordhash");
        }
        return userRepo.save(user);
    }

    @DeleteMapping("/users/{id}")
    public void deleteUser(@PathVariable Integer id) {
        userRepo.deleteById(id);
    }

    // 3. Tab 2: Hobbies & Categories
    @GetMapping("/categories")
    public List<Category> getAllCategories() {
        return categoryRepo.findAll();
    }

    @GetMapping("/hobbies")
    public List<Hobby> getAllHobbies() {
        return hobbyRepo.findAll();
    }

    @PostMapping("/hobbies")
    public Hobby addHobby(@RequestBody Hobby hobby) {
        return hobbyRepo.save(hobby);
    }

    @DeleteMapping("/hobbies/{id}")
    public void deleteHobby(@PathVariable Integer id) {
        hobbyRepo.deleteById(id);
    }

    // 4. Tab 3: Learning Resources (Lessons)
    @GetMapping("/lessons")
    public List<Lesson> getAllLessons() {
        return lessonRepo.findAll();
    }

    @PostMapping("/lessons")
    public Lesson addLesson(@RequestBody Lesson lesson) {
        return lessonRepo.save(lesson);
    }

    @DeleteMapping("/lessons/{id}")
    public void deleteLesson(@PathVariable Integer id) {
        lessonRepo.deleteById(id);
    }

    // 5. Tab 4: Workshops & Stores
    @GetMapping("/workshops-stores")
    public List<WorkshopStore> getAllWorkshopsAndStores() {
        return workshopStoreRepo.findAll();
    }

    @PostMapping("/workshops-stores")
    public WorkshopStore addWorkshopOrStore(@RequestBody WorkshopStore listing) {
        return workshopStoreRepo.save(listing);
    }

    @DeleteMapping("/workshops-stores/{id}")
    public void deleteWorkshopOrStore(@PathVariable Integer id) {
        workshopStoreRepo.deleteById(id);
    }

    // 6. Tab 5: Surveys & Feedback
    @GetMapping("/reviews")
    public List<ReviewFeedback> getAllReviews() {
        return reviewRepo.findAll();
    }

    @PostMapping("/reviews")
    public ReviewFeedback addReview(@RequestBody ReviewFeedback review) {
        return reviewRepo.save(review);
    }

    @DeleteMapping("/reviews/{id}")
    public void deleteReview(@PathVariable Integer id) {
        reviewRepo.deleteById(id);
    }
    
 // Update User
    @PutMapping("/users/{id}")
    public User updateUser(@PathVariable Integer id, @RequestBody User updated) {
        return userRepo.findById(id).map(user -> {
            user.setFullName(updated.getFullName());
            user.setEmail(updated.getEmail());
            user.setRole(updated.getRole());
            user.setPreferredLevel(updated.getPreferredLevel());
            user.setIsActive(updated.getIsActive());
            return userRepo.save(user);
        }).orElseThrow(() -> new RuntimeException("User not found"));
    }

    // Update Hobby
    @PutMapping("/hobbies/{id}")
    public Hobby updateHobby(@PathVariable Integer id, @RequestBody Hobby updated) {
        return hobbyRepo.findById(id).map(hobby -> {
            hobby.setTitle(updated.getTitle());
            hobby.setDescription(updated.getDescription());
            hobby.setSkillLevel(updated.getSkillLevel());
            hobby.setTimeCommitment(updated.getTimeCommitment());
            hobby.setCategory(updated.getCategory());
            hobby.setIsActive(updated.getIsActive());
            return hobbyRepo.save(hobby);
        }).orElseThrow(() -> new RuntimeException("Hobby not found"));
    }

    // Update Lesson
    @PutMapping("/lessons/{id}")
    public Lesson updateLesson(@PathVariable Integer id, @RequestBody Lesson updated) {
        return lessonRepo.findById(id).map(lesson -> {
            lesson.setLessonTitle(updated.getLessonTitle());
            lesson.setDescription(updated.getDescription());
            lesson.setTutorialUrl(updated.getTutorialUrl());
            lesson.setDurationMinutes(updated.getDurationMinutes());
            lesson.setPointsReward(updated.getPointsReward());
            return lessonRepo.save(lesson);
        }).orElseThrow(() -> new RuntimeException("Lesson not found"));
    }

    // Update Workshop / Store
    @PutMapping("/workshops-stores/{id}")
    public WorkshopStore updateWorkshopStore(@PathVariable Integer id, @RequestBody WorkshopStore updated) {
        return workshopStoreRepo.findById(id).map(item -> {
            item.setTitle(updated.getTitle());
            item.setListingType(updated.getListingType());
            item.setAddressOrLocation(updated.getAddressOrLocation());
            item.setScheduleInfo(updated.getScheduleInfo());
            item.setFeeOrContact(updated.getFeeOrContact());
            item.setSeatsLeft(updated.getSeatsLeft());
            item.setIsActive(updated.getIsActive());
            return workshopStoreRepo.save(item);
        }).orElseThrow(() -> new RuntimeException("Listing not found"));
    }
}